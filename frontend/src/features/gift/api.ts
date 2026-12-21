import { FunctionsHttpError } from '@supabase/supabase-js'
import { errorCode, isInvalidUuid, isUniqueViolation, raisedMessage } from '../../lib/errors'
import { PENDING_TABLE_MISSING, pendingFrom, pendingRpc } from '../../lib/pending'
import { supabase } from '../../lib/supabase'
import type { ReportReason } from '../tree/api'
import { parseStickers, type GiftBoxInput, type GiftKind, type GiftMusic, type GiftSticker, type YoutubeFailure } from './gift'
import type { OpenedGift, ReportOutcome } from './open'

export async function placeGift(
  groupId: string,
  kind: GiftKind,
  recipientId: string | null,
  box: GiftBoxInput,
): Promise<string> {
  const { data, error } = await supabase.rpc('place_gift', {
    p_group_id: groupId,
    p_kind: kind,
    // Generated arg types are never nullable; place_gift ignores the recipient of a manito box.
    p_recipient_id: (kind === 'designated' ? recipientId : null) as string,
    p_box: box,
  })
  if (error) throw error
  return data
}

export async function updateGift(boxId: string, box: GiftBoxInput): Promise<void> {
  const { error } = await supabase.rpc('update_gift', { p_box_id: boxId, p_box: box })
  if (error) throw error
}

export async function deleteGift(boxId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_gift', { p_box_id: boxId })
  if (error) throw error
}

export async function uploadGiftPhoto(userId: string, jpeg: Blob): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('gift-photos').upload(path, jpeg, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

// BE-17: the drawing on the wrapping. The bucket is public; the path is known only to the group, through gift_boxes.
// A manito recipient reads the path before opening, so it carries no user id; Storage records the uploader.
export async function uploadGiftFace(png: Blob): Promise<string> {
  const path = `${crypto.randomUUID()}.png`
  const { error } = await supabase.storage.from('gift-faces').upload(path, png, { contentType: 'image/png' })
  if (error) throw error
  return path
}

// Best effort, and never a drawing some box still shows: a save whose reply was lost may have stored the path.
// Failing leaves a stray file, which the season-end purge takes.
export async function removeGiftFace(path: string): Promise<void> {
  const used = await supabase.from('gift_boxes').select('id').eq('faces->>front', path).limit(1)
  if (used.error || used.data.length > 0) return
  const { error } = await supabase.storage.from('gift-faces').remove([path])
  if (error) console.error('gift face removal failed', error)
}

export const giftFaceUrl = (path: string): string => supabase.storage.from('gift-faces').getPublicUrl(path).data.publicUrl

// faces is jsonb; only front is drawn on.
export const frontFace = (faces: unknown): string | null => {
  const front = typeof faces === 'object' && faces !== null && 'front' in faces ? faces.front : null
  return typeof front === 'string' ? front : null
}

// Signed URLs for photos I uploaded, or, once open, photos in a box I received. A path the bucket would not sign
// is left out.
export async function signGiftPhotos(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map()
  const { data, error } = await supabase.storage.from('gift-photos').createSignedUrls(paths, 3600)
  if (error) throw error
  return new Map(data.flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])))
}

export type MyGift = { id: string; groupId: string; kind: GiftKind; recipientId: string | null; box: GiftBoxInput }

// null when the box does not exist or I did not send it: the contents row is readable by its sender only.
export async function fetchMyGift(boxId: string, userId: string): Promise<MyGift | null> {
  const { data, error } = await supabase
    .from('gift_box_contents')
    .select('box_id, letter, photo_paths, youtube_id, gift_boxes(group_id, kind, recipient_id, box_color, ribbon_color, stickers, faces)')
    .eq('box_id', boxId)
    .eq('sender_id', userId)
    .maybeSingle()
  if (isInvalidUuid(error)) return null
  if (error) throw error
  if (!data) return null
  const outside = data.gift_boxes
  const face = frontFace(outside.faces)
  return {
    id: data.box_id,
    groupId: outside.group_id,
    // The table's check constraint allows only these two kinds.
    kind: outside.kind === 'manito' ? 'manito' : 'designated',
    recipientId: outside.recipient_id,
    box: {
      box_color: outside.box_color,
      ribbon_color: outside.ribbon_color,
      stickers: parseStickers(outside.stickers),
      letter: data.letter,
      photo_paths: data.photo_paths,
      youtube_id: data.youtube_id,
      faces: face ? { front: face } : {},
    },
  }
}

type YoutubeMeta = { video_id: string; title: string; author_name: string }

const isYoutubeMeta = (body: unknown): body is YoutubeMeta => {
  const meta = body as YoutubeMeta | null
  return typeof meta?.video_id === 'string' && typeof meta.title === 'string' && typeof meta.author_name === 'string'
}

// Found songs by link, so reopening a gift does not ask youtube-meta again this session.
const foundMusic = new Map<string, GiftMusic>()

// BE-09. Until the function is deployed the call fails like any other and reads as 'failed'.
export async function lookupYoutube(raw: string): Promise<{ music: GiftMusic } | { failure: YoutubeFailure }> {
  const url = raw.trim()
  const found = foundMusic.get(url)
  if (found) return { music: found }
  const { data, error } = await supabase.functions.invoke<unknown>('youtube-meta', { body: { url } })
  if (!error) {
    if (isYoutubeMeta(data)) {
      const music = { videoId: data.video_id, meta: { title: data.title, author: data.author_name } }
      foundMusic.set(url, music)
      return { music }
    }
    console.error('youtube-meta returned an unexpected body', data)
    return { failure: 'failed' }
  }
  console.error('youtube-meta failed', error)
  const body: unknown = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null
  const reason = typeof body === 'object' && body !== null && 'error' in body ? body.error : null
  return { failure: reason === 'invalid_url' || reason === 'not_playable' ? reason : 'failed' }
}

// The outside of a box I received: all a recipient may see before opening it (BE-02). The sender stays hidden;
// kind is part of the outside. openedAt is set once I open it.
export type ReceivedGift = {
  id: string
  groupId: string
  kind: GiftKind
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  face: string | null
  openedAt: string | null
}

export async function fetchReceivedGifts(recipientId: string): Promise<ReceivedGift[]> {
  const { data, error } = await supabase
    .from('gift_boxes')
    .select('id, group_id, kind, box_color, ribbon_color, stickers, faces, opened_at')
    .eq('recipient_id', recipientId)
    // created_at is not readable: it equals the sender's joined_at in an all-manito group (BE-02).
    .order('id')
  if (error) throw error
  return data.map((b) => ({
    id: b.id,
    groupId: b.group_id,
    kind: b.kind === 'manito' ? 'manito' : 'designated',
    boxColor: b.box_color,
    ribbonColor: b.ribbon_color,
    stickers: parseStickers(b.stickers),
    face: frontFace(b.faces),
    openedAt: b.opened_at,
  }))
}

// BE-11: only the recipient may report a box, and only once it can be opened. Reports cannot be read back, so
// "already reported" is known only from the insert being refused as a duplicate.
export async function reportGift(boxId: string, reason: ReportReason): Promise<ReportOutcome> {
  const { error } = await supabase.from('reports').insert({ target_type: 'gift', target_id: boxId, reason })
  if (!error) return 'reported'
  if (isUniqueViolation(error)) return 'already'
  const raised = raisedMessage(error)
  if (raised === 'rate_limited' || raised === 'not_recipient' || raised === 'not_opened_yet') return raised
  throw error
}

export async function openGift(boxId: string): Promise<OpenedGift> {
  const { data, error } = await pendingRpc('open_gift', { p_box_id: boxId })
  if (error) throw error
  return {
    boxId: data.box_id,
    kind: data.kind,
    openedAt: data.opened_at,
    sender: { nickname: data.sender.nickname, avatarPath: data.sender.avatar_path },
    letter: data.letter,
    photoPaths: data.photo_paths,
    youtubeId: data.youtube_id,
  }
}

// null when I have not replied to this box yet.
export async function fetchReply(boxId: string): Promise<string | null> {
  const { data, error } = await pendingFrom('gift_replies').select('message').eq('box_id', boxId).maybeSingle()
  // ponytail: until BE-11 creates gift_replies, PostgREST answers 404 PGRST205. Read that as "no reply yet" so the
  // box still opens; delete this line with the PendingTables entry.
  if (errorCode(error) === PENDING_TABLE_MISSING) return null
  if (error) throw error
  return data?.message ?? null
}

export type SentGift = {
  id: string
  kind: GiftKind
  groupName: string
  // null for a manito gift the draw found no one for.
  recipient: { nickname: string; avatarPath: string | null } | null
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  face: string | null
  reply: string | null
}

// Every box I sent, with the thank-you line its recipient wrote. Policies let me read only replies to boxes I sent
// or received, so they are read unfiltered and matched by box.
export async function fetchSentGifts(userId: string): Promise<SentGift[]> {
  const [sent, replies] = await Promise.all([
    supabase
      .from('gift_box_contents')
      .select('box_id, gift_boxes(kind, box_color, ribbon_color, stickers, faces, groups(name), profiles(nickname, avatar_path))')
      .eq('sender_id', userId)
      .order('box_id'),
    pendingFrom('gift_replies').select('box_id, message'),
  ])
  if (sent.error) throw sent.error
  if (replies.error) throw replies.error
  const messages = new Map(replies.data.map((r) => [r.box_id, r.message]))
  // As in fetchSentBoxes, a box whose outside RLS hides from me is skipped.
  return sent.data.flatMap(({ box_id, gift_boxes: b }) =>
    b
      ? [
          {
            id: box_id,
            kind: b.kind === 'manito' ? ('manito' as const) : ('designated' as const),
            groupName: b.groups.name,
            recipient: b.profiles && { nickname: b.profiles.nickname, avatarPath: b.profiles.avatar_path },
            boxColor: b.box_color,
            ribbonColor: b.ribbon_color,
            stickers: parseStickers(b.stickers),
            face: frontFace(b.faces),
            reply: messages.get(box_id) ?? null,
          },
        ]
      : [],
  )
}

export async function sendReply(boxId: string, message: string): Promise<void> {
  const { error } = await pendingFrom('gift_replies').insert({ box_id: boxId, message: message.trim() })
  if (error) throw error
}
