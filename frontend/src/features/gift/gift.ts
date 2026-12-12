import { raisedMessage } from '../../lib/errors'
import { countChars } from '../../lib/text'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'

export type GiftSticker = { id: string; x: number; y: number }

// The box that create_group, join_group and place_gift take (backend/spec/README.md "선물 입력 형식").
// letter and youtube_id are null when empty, photo_paths is []; at least one of the three must be set.
export type GiftBoxInput = {
  box_color: string
  ribbon_color: string
  stickers: GiftSticker[]
  letter: string | null
  photo_paths: string[]
  youtube_id: string | null
}

export type GiftKind = 'designated' | 'manito'

export type GiftColor = { id: string; label: string; swatch: string }

// Placeholder look until the designer's palette and stickers arrive. Ids are stored in gift_boxes, so never
// rename or remove one; swap only its label, swatch class (a --color-gift-* token in index.css) or emoji.
export const GIFT_LOOK: {
  box: readonly GiftColor[]
  ribbon: readonly GiftColor[]
  stickers: readonly { id: string; emoji: string }[]
} = {
  box: [
    { id: 'red', label: '빨강', swatch: 'bg-gift-red' },
    { id: 'green', label: '초록', swatch: 'bg-gift-green' },
    { id: 'navy', label: '남색', swatch: 'bg-gift-navy' },
    { id: 'pink', label: '분홍', swatch: 'bg-gift-pink' },
  ],
  ribbon: [
    { id: 'gold', label: '금색', swatch: 'bg-gift-gold' },
    { id: 'silver', label: '은색', swatch: 'bg-gift-silver' },
    { id: 'white', label: '흰색', swatch: 'bg-gift-white' },
    { id: 'red', label: '빨강', swatch: 'bg-gift-red' },
  ],
  stickers: [
    { id: 'star', emoji: '⭐' },
    { id: 'snowflake', emoji: '❄️' },
    { id: 'heart', emoji: '❤️' },
    { id: 'bell', emoji: '🔔' },
    { id: 'candy', emoji: '🍬' },
    { id: 'holly', emoji: '🌿' },
  ],
}

// The columns are free text, so a box saved with a retired color still draws.
export const giftColor = (part: 'box' | 'ribbon', id: string): GiftColor =>
  GIFT_LOOK[part].find((c) => c.id === id) ?? GIFT_LOOK[part][0]

export const GIFT_STICKER_MAX = 20

// Stickers go on fixed spots on the box front (x, y as fractions of the art), one per spot.
export const STICKER_SLOTS: readonly { x: number; y: number }[] = Array.from({ length: GIFT_STICKER_MAX }, (_, i) => ({
  x: Math.round((0.2 + (i % 5) * 0.15) * 100) / 100,
  y: Math.round((0.45 + Math.floor(i / 5) * 0.15) * 100) / 100,
}))

export function addSticker(stickers: GiftSticker[], id: string): GiftSticker[] {
  const slot = STICKER_SLOTS.find((s) => !stickers.some((t) => t.x === s.x && t.y === s.y))
  return stickers.length >= GIFT_STICKER_MAX || !slot ? stickers : [...stickers, { id, ...slot }]
}

// gift_boxes.stickers is jsonb; keep only entries of the input shape.
export const parseStickers = (json: unknown): GiftSticker[] =>
  Array.isArray(json)
    ? json.filter(
        (s): s is GiftSticker =>
          typeof s === 'object' && s !== null &&
          typeof s.id === 'string' && typeof s.x === 'number' && typeof s.y === 'number',
      )
    : []

export const GIFT_LETTER_MAX = 1000
export const GIFT_PHOTO_MAX = 5
export const GIFT_PHOTO_EDGE = 1600

// A picked photo has a local preview from the moment it is resized. A stored one has its path and a signed URL,
// or no preview when signing failed.
export type GiftPhoto =
  | { key: string; status: 'uploading'; preview: string }
  | { key: string; status: 'failed'; preview: string; jpeg: Blob }
  | { key: string; status: 'ready'; preview: string | null; path: string }

// meta is null for a stored song whose title could not be looked up again.
export type GiftMusic = { videoId: string; meta: { title: string; author: string } | null }

export const youtubeThumbnail = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

export type GiftDraft = {
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  letter: string
  photos: GiftPhoto[]
  music: GiftMusic | null
}

export const emptyDraft = (): GiftDraft => ({
  boxColor: GIFT_LOOK.box[0].id,
  ribbonColor: GIFT_LOOK.ribbon[0].id,
  stickers: [],
  letter: '',
  photos: [],
  music: null,
})

// Keeps stored ids this build does not know, so editing only the letter does not repaint the box.
export const draftFrom = (
  box: GiftBoxInput,
  previews: ReadonlyMap<string, string> = new Map(),
  musicMeta: GiftMusic['meta'] = null,
): GiftDraft => ({
  boxColor: box.box_color,
  ribbonColor: box.ribbon_color,
  stickers: box.stickers,
  letter: box.letter ?? '',
  photos: box.photo_paths.map((path) => ({ key: path, status: 'ready', path, preview: previews.get(path) ?? null })),
  music: box.youtube_id ? { videoId: box.youtube_id, meta: musicMeta } : null,
})

export const toGiftBoxInput = (draft: GiftDraft): GiftBoxInput => ({
  box_color: draft.boxColor,
  ribbon_color: draft.ribbonColor,
  stickers: draft.stickers,
  letter: draft.letter.trim() || null,
  photo_paths: draft.photos.flatMap((p) => (p.status === 'ready' ? [p.path] : [])),
  youtube_id: draft.music?.videoId ?? null,
})

export type GiftProblem = 'empty' | 'letter_too_long' | 'too_many_photos'

export function validateGift(input: GiftBoxInput): GiftProblem | null {
  const letter = input.letter?.trim() ?? ''
  if (!letter && input.photo_paths.length === 0 && !input.youtube_id) return 'empty'
  if (countChars(letter) > GIFT_LETTER_MAX) return 'letter_too_long'
  return input.photo_paths.length > GIFT_PHOTO_MAX ? 'too_many_photos' : null
}

// Why the send button is off. A photo still uploading or failed would otherwise drop out of the box unseen.
export type DraftProblem = GiftProblem | 'photo_uploading' | 'photo_failed'

export function draftProblem(draft: GiftDraft): DraftProblem | null {
  if (draft.photos.some((p) => p.status === 'uploading')) return 'photo_uploading'
  if (draft.photos.some((p) => p.status === 'failed')) return 'photo_failed'
  return validateGift(toGiftBoxInput(draft))
}

export const DRAFT_PROBLEM_MESSAGE: Record<DraftProblem, string> = {
  empty: '편지, 사진, 음반 중 하나는 넣어 주세요',
  letter_too_long: `편지는 ${GIFT_LETTER_MAX}자까지 쓸 수 있어요`,
  too_many_photos: `사진은 ${GIFT_PHOTO_MAX}장까지 넣을 수 있어요`,
  photo_uploading: '사진을 올리는 중이에요',
  photo_failed: '올리지 못한 사진을 다시 올리거나 지워 주세요',
}

// Router state passes through structured clone and back from Kakao's consent screen, so check it before use.
export const isGiftBoxInput = (value: unknown): value is GiftBoxInput => {
  const box = value as GiftBoxInput | null
  return (
    typeof box?.box_color === 'string' &&
    typeof box.ribbon_color === 'string' &&
    Array.isArray(box.stickers) &&
    parseStickers(box.stickers).length === box.stickers.length &&
    (box.letter === null || typeof box.letter === 'string') &&
    Array.isArray(box.photo_paths) &&
    box.photo_paths.every((p) => typeof p === 'string') &&
    (box.youtube_id === null || typeof box.youtube_id === 'string')
  )
}

// Codes from the backend error table that a gift save, or a create or join carrying a box, can raise.
export type GiftFailure =
  | 'already_sent'
  | 'empty_contents'
  | 'invalid_recipient'
  | 'invalid_photo_path'
  | 'not_sender'
  | 'manito_box_locked'
  | 'manito_box_required'
  | 'not_member'
  | 'deadline_passed'
  | 'group_full'
  | 'invite_not_found'
  | 'invalid_gift_box'
  | 'rate_limited'
  | 'service_not_open'
  | 'failed'

// settled: sending the same box again cannot succeed, so the letter turns read-only with [편지 복사].
export const GIFT_FAILURE: Record<GiftFailure, { message: string; settled: boolean }> = {
  already_sent: { message: '이미 선물을 놓았어요', settled: true },
  empty_contents: { message: '편지, 사진, 음반 중 하나는 넣어 주세요', settled: false },
  // Not settled: the sender can still switch to manito.
  invalid_recipient: { message: '받을 수 없는 사람이에요', settled: false },
  invalid_photo_path: { message: '사진을 다시 올려 주세요', settled: false },
  not_sender: { message: '내가 보낸 선물만 고칠 수 있어요', settled: true },
  manito_box_locked: { message: '모두 마니또 선물은 지울 수 없어요', settled: true },
  manito_box_required: { message: '마니또 선물을 먼저 만들어 주세요', settled: false },
  not_member: { message: '이 그룹의 멤버가 아니에요', settled: true },
  deadline_passed: { message: '마감됐어요', settled: true },
  group_full: { message: '가득 찼어요', settled: true },
  invite_not_found: { message: '초대 링크를 찾을 수 없어요', settled: true },
  invalid_gift_box: { message: '상자를 다시 꾸며 주세요', settled: false },
  rate_limited: { message: '잠시 후 다시 시도해 주세요', settled: false },
  service_not_open: { message: '12/21에 열려요', settled: false },
  failed: { message: SAVE_FAILURE_MESSAGE.failed, settled: false },
}

export function giftFailure(e: unknown): GiftFailure {
  const code = raisedMessage(e)
  return code && Object.hasOwn(GIFT_FAILURE, code) ? (code as GiftFailure) : 'failed'
}

// F8-10: the entry-mode box survives a reload or a closed tab, kept per user and invite code plus one key per user
// for group create, so another account in the same browser never sees it. It holds no photos: entry mode has none.
const ENTRY_PREFIX = 'giftEntry:'
export const entryDraftKey = (userId: string, inviteCode: string | null): string =>
  inviteCode ? `${ENTRY_PREFIX}${userId}:join:${inviteCode}` : `${ENTRY_PREFIX}${userId}:create`

type StoredEntry = { box: GiftBoxInput; musicMeta: GiftMusic['meta'] }

const isMusicMeta = (value: unknown): value is GiftMusic['meta'] => {
  const meta = value as GiftMusic['meta'] | undefined
  return meta === null || (typeof meta?.title === 'string' && typeof meta.author === 'string')
}

// Storage that is full or blocked only costs the box its survival across a reload.
export function storeEntryDraft(key: string, draft: GiftDraft): void {
  const entry: StoredEntry = { box: toGiftBoxInput(draft), musicMeta: draft.music?.meta ?? null }
  try {
    localStorage.setItem(key, JSON.stringify(entry))
  } catch (e) {
    console.error('entry draft store failed', e)
  }
}

export function loadEntryDraft(key: string): GiftDraft | null {
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredEntry> | null
    return isGiftBoxInput(entry?.box) && isMusicMeta(entry.musicMeta) ? draftFrom(entry.box, new Map(), entry.musicMeta) : null
  } catch {
    return null
  }
}

export function forgetEntryDraft(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch (e) {
    console.error('entry draft removal failed', e)
  }
}

// On sign-out: the next person on this browser starts with no one's boxes.
export function forgetAllEntryDrafts(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    for (const key of keys) if (key?.startsWith(ENTRY_PREFIX)) localStorage.removeItem(key)
  } catch (e) {
    console.error('entry drafts removal failed', e)
  }
}

export type YoutubeFailure = 'invalid_url' | 'not_playable' | 'failed'

export const YOUTUBE_FAILURE_MESSAGE: Record<YoutubeFailure, string> = {
  invalid_url: 'YouTube 링크만 넣을 수 있어요',
  not_playable: '재생할 수 없는 링크예요',
  failed: '링크를 확인하지 못했어요. 잠시 후 다시 시도해 주세요',
}

// Hex for the SVG art (design/art.ts gift()), which cannot read a Tailwind class. Same values as the
// --color-gift-* tokens in index.css; an unknown stored id falls back like giftColor.
const GIFT_HEX: Record<string, string> = {
  red: '#c63428',
  green: '#1b5e43',
  navy: '#233d5a',
  pink: '#7a2e46',
  gold: '#e6b84c',
  silver: '#c4cddb',
  white: '#faf6ee',
}
export const giftHex = (part: 'box' | 'ribbon', id: string): string => GIFT_HEX[giftColor(part, id).id]
