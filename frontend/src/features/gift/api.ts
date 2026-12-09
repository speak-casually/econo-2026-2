import { FunctionsHttpError } from '@supabase/supabase-js'
import { errorCode, isInvalidUuid } from '../../lib/errors'
import { PENDING_TABLE_MISSING, pendingFrom, pendingRpc } from '../../lib/pending'
import { supabase } from '../../lib/supabase'
import { parseFaces, parseSize, spotFrom, type Faces } from './boxShape'
import { parseStickers, type DrawingId, type GiftBoxInput, type GiftKind, type GiftMusic, type YoutubeFailure } from './gift'
import { parseLayout } from './layout'
import type { OpenedGift } from './open'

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

// A drawing goes up as a PNG. A face drawing is public by its unguessable path, like a card image, and sits at the
// bucket root: the storage owner, not a folder, says whose it is (BE-17). The letter's is in the private photo
// bucket under my folder and is signed like a photo.
export async function uploadGiftDrawing(userId: string, id: DrawingId, png: Blob): Promise<string> {
  const path = id === 'letter' ? `${userId}/${crypto.randomUUID()}.png` : `${crypto.randomUUID()}.png`
  const { error } = await supabase.storage
    .from(id === 'letter' ? 'gift-photos' : 'gift-faces')
    .upload(path, png, { contentType: 'image/png' })
  if (error) throw error
  return path
}

// Built from the project URL with no request, so a list of boxes costs nothing to draw.
export const giftFaceUrl = (path: string): string => supabase.storage.from('gift-faces').getPublicUrl(path).data.publicUrl

export function giftFaceUrls(faces: Faces<string>): Faces<string> {
  return Object.fromEntries(Object.entries(faces).map(([face, path]) => [face, giftFaceUrl(path)]))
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
    .select(
      'box_id, letter, photo_paths, youtube_id, letter_drawing_path, layout, gift_boxes(group_id, kind, recipient_id, box_color, ribbon_color, stickers, size_w, size_d, size_h, faces, spot_x, spot_y)',
    )
    .eq('box_id', boxId)
    .eq('sender_id', userId)
    .maybeSingle()
  if (isInvalidUuid(error)) return null
  if (error) throw error
  if (!data) return null
  const outside = data.gift_boxes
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
      size: parseSize({ w: outside.size_w, d: outside.size_d, h: outside.size_h }),
      faces: parseFaces(outside.faces),
      spot: spotFrom(outside.spot_x, outside.spot_y),
      letter_drawing_path: data.letter_drawing_path,
      layout: parseLayout(data.layout),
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
    letterDrawingPath: data.letter_drawing_path,
    layout: parseLayout(data.layout),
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

export async function sendReply(boxId: string, message: string): Promise<void> {
  const { error } = await pendingFrom('gift_replies').insert({ box_id: boxId, message: message.trim() })
  if (error) throw error
}
