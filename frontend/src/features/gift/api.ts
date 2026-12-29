import { FunctionsHttpError } from '@supabase/supabase-js'
import { isInvalidUuid, isUniqueViolation, raisedMessage } from '../../lib/errors'
import { pendingRpc } from '../../lib/pending'
import { onForgetScreens } from '../../lib/screenData'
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

// Signed URLs stay valid for 60 min; reuse within 50 min so switching boxes never re-signs.
const SIGNED_PHOTO_TTL_MS = 50 * 60 * 1000
const signedPhotos = new Map<string, { url: string; expiresAt: number }>()
const preloadedPhotos = new Set<string>()

function preloadImageUrl(url: string): void {
  if (typeof Image === 'undefined' || preloadedPhotos.has(url)) return
  preloadedPhotos.add(url)
  const img = new Image()
  img.src = url
}

export function cachedGiftPhotos(paths: string[]): Map<string, string> | null {
  if (paths.length === 0) return new Map()
  const now = Date.now()
  const urls = new Map<string, string>()
  for (const path of paths) {
    const hit = signedPhotos.get(path)
    if (!hit || hit.expiresAt <= now) return null
    urls.set(path, hit.url)
  }
  return urls
}

// Signed URLs for photos I uploaded, or, once open, photos in a box I received. A path the bucket would not sign
// is left out.
export async function signGiftPhotos(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map()
  const now = Date.now()
  const urls = new Map<string, string>()
  const missing: string[] = []
  for (const path of paths) {
    const hit = signedPhotos.get(path)
    if (hit && hit.expiresAt > now) {
      urls.set(path, hit.url)
      preloadImageUrl(hit.url)
    } else {
      missing.push(path)
    }
  }
  if (missing.length === 0) return urls
  const { data, error } = await supabase.storage.from('gift-photos').createSignedUrls(missing, 3600)
  if (error) throw error
  const expiresAt = Date.now() + SIGNED_PHOTO_TTL_MS
  for (const s of data) {
    if (s.path && s.signedUrl) {
      signedPhotos.set(s.path, { url: s.signedUrl, expiresAt })
      urls.set(s.path, s.signedUrl)
      preloadImageUrl(s.signedUrl)
    }
  }
  return urls
}

export type MyGift = { id: string; groupId: string; roundId: string; kind: GiftKind; recipientId: string | null; box: GiftBoxInput }

// null when the box does not exist or I did not send it: the contents row is readable by its sender only.
export async function fetchMyGift(boxId: string, userId: string): Promise<MyGift | null> {
  const { data, error } = await supabase
    .from('gift_box_contents')
    .select('box_id, letter, photo_paths, youtube_id, gift_boxes(group_id, round_id, kind, recipient_id, box_color, ribbon_color, stickers, faces)')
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
    roundId: outside.round_id,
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
const youtubeInFlight = new Map<string, Promise<{ music: GiftMusic } | { failure: YoutubeFailure }>>()

export function cachedYoutubeMeta(videoId: string): GiftMusic['meta'] {
  return foundMusic.get(`https://youtu.be/${videoId}`)?.meta ?? null
}

// BE-09. Until the function is deployed the call fails like any other and reads as 'failed'.
export async function lookupYoutube(raw: string): Promise<{ music: GiftMusic } | { failure: YoutubeFailure }> {
  const url = raw.trim()
  const found = foundMusic.get(url)
  if (found) return { music: found }
  const pending = youtubeInFlight.get(url)
  if (pending) return pending
  const req = (async (): Promise<{ music: GiftMusic } | { failure: YoutubeFailure }> => {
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
  })().finally(() => {
    youtubeInFlight.delete(url)
  })
  youtubeInFlight.set(url, req)
  return req
}

// The outside of a box I received: all a recipient may see before opening it (BE-02). The sender stays hidden;
// kind is part of the outside. openedAt is set once I open it.
export type ReceivedGift = {
  id: string
  round: { id: string; openAt: Date }
  kind: GiftKind
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  face: string | null
  openedAt: string | null
}

// Those of every round of the group: the newest is what lies in my house, the others are my past gifts.
export async function fetchReceivedGifts(groupId: string, recipientId: string): Promise<ReceivedGift[]> {
  const { data, error } = await supabase
    .from('gift_boxes')
    .select('id, kind, box_color, ribbon_color, stickers, faces, opened_at, gift_rounds(id, open_at)')
    .eq('group_id', groupId)
    .eq('recipient_id', recipientId)
    // created_at is not readable: it equals the sender's joined_at in an all-manito group (BE-02).
    .order('id')
  if (error) throw error
  return data.map((b) => ({
    id: b.id,
    round: { id: b.gift_rounds.id, openAt: new Date(b.gift_rounds.open_at) },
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

const openedGifts = new Map<string, OpenedGift>()
const openingInFlight = new Map<string, Promise<OpenedGift>>()
const cachedReplies = new Map<string, string | null>()
const replyInFlight = new Map<string, Promise<string | null>>()

onForgetScreens(() => {
  openedGifts.clear()
  openingInFlight.clear()
  signedPhotos.clear()
  preloadedPhotos.clear()
  cachedReplies.clear()
  replyInFlight.clear()
  foundMusic.clear()
  youtubeInFlight.clear()
})

export const cachedOpenedGift = (boxId: string): OpenedGift | undefined => openedGifts.get(boxId)

export const cachedReply = (boxId: string): string | null | undefined =>
  cachedReplies.has(boxId) ? cachedReplies.get(boxId) : undefined

export async function openGift(boxId: string): Promise<OpenedGift> {
  const hit = openedGifts.get(boxId)
  if (hit) return hit
  const pending = openingInFlight.get(boxId)
  if (pending) return pending
  const req = (async (): Promise<OpenedGift> => {
    const { data, error } = await pendingRpc('open_gift', { p_box_id: boxId })
    if (error) throw error
    const gift: OpenedGift = {
      boxId: data.box_id,
      kind: data.kind,
      openedAt: data.opened_at,
      sender: { nickname: data.sender.nickname, avatarPath: data.sender.avatar_path },
      letter: data.letter,
      photoPaths: data.photo_paths,
      youtubeId: data.youtube_id,
    }
    openedGifts.set(boxId, gift)
    return gift
  })().finally(() => {
    openingInFlight.delete(boxId)
  })
  openingInFlight.set(boxId, req)
  return req
}

// null when I have not replied to this box yet.
export async function fetchReply(boxId: string): Promise<string | null> {
  if (cachedReplies.has(boxId)) return cachedReplies.get(boxId) ?? null
  const pending = replyInFlight.get(boxId)
  if (pending) return pending
  const req = (async (): Promise<string | null> => {
    const { data, error } = await supabase.from('gift_replies').select('message').eq('box_id', boxId).maybeSingle()
    if (error) throw error
    const message = data?.message ?? null
    cachedReplies.set(boxId, message)
    return message
  })().finally(() => {
    replyInFlight.delete(boxId)
  })
  replyInFlight.set(boxId, req)
  return req
}

export function warmOpenedGift(boxId: string, onYoutube?: () => void): void {
  void openGift(boxId)
    .then((gift) => {
      if (gift.photoPaths.length > 0) void signGiftPhotos(gift.photoPaths).catch(() => {})
      void fetchReply(boxId).catch(() => {})
      if (gift.youtubeId) {
        onYoutube?.()
        void lookupYoutube(`https://youtu.be/${gift.youtubeId}`).catch(() => {})
      }
    })
    .catch(() => {})
}

export type SentGift = {
  id: string
  kind: GiftKind
  groupName: string
  openAt: Date
  // null for a manito gift the draw found no one for, or one not drawn yet.
  recipient: { nickname: string; avatarPath: string | null } | null
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  face: string | null
  reply: string | null
  // The first member to come in after the opening draws; until then a manito gift has no recipient.
  drawn: boolean
}

// Every box I sent that has opened, the newest round first, with the thank-you line its recipient wrote. Policies let me read only replies to boxes I sent
// or received, so they are read unfiltered and matched by box.
export async function fetchSentGifts(userId: string): Promise<SentGift[]> {
  const [sent, replies] = await Promise.all([
    supabase
      .from('gift_box_contents')
      .select('box_id, gift_boxes!inner(kind, box_color, ribbon_color, stickers, faces, groups(name), gift_rounds!inner(open_at, draws(round_id)), profiles(nickname, avatar_path))')
      .lte('gift_boxes.gift_rounds.open_at', new Date().toISOString())
      .eq('sender_id', userId)
      .order('box_id'),
    supabase.from('gift_replies').select('box_id, message'),
  ])
  if (sent.error) throw sent.error
  if (replies.error) throw replies.error
  const messages = new Map(replies.data.map((r) => [r.box_id, r.message]))
  return sent.data
    .map(({ box_id, gift_boxes: b }) => ({
      id: box_id,
      kind: b.kind === 'manito' ? ('manito' as const) : ('designated' as const),
      groupName: b.groups.name,
      openAt: new Date(b.gift_rounds.open_at),
      recipient: b.profiles && { nickname: b.profiles.nickname, avatarPath: b.profiles.avatar_path },
      boxColor: b.box_color,
      ribbonColor: b.ribbon_color,
      stickers: parseStickers(b.stickers),
      face: frontFace(b.faces),
      reply: messages.get(box_id) ?? null,
      drawn: b.gift_rounds.draws.length > 0,
    }))
    .sort((a, b) => b.openAt.getTime() - a.openAt.getTime())
}

export async function sendReply(boxId: string, message: string): Promise<void> {
  const trimmed = message.trim()
  const { error } = await supabase.from('gift_replies').insert({ box_id: boxId, message: trimmed })
  if (error) throw error
  cachedReplies.set(boxId, trimmed)
}
