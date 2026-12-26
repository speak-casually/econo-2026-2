import { TOSS } from '../../lib/toss'
import { NOT_OPEN_MESSAGE, raisedMessage } from '../../lib/errors'
import { normalTurn } from '../../design/turn'
import { countChars } from '../../lib/text'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import { isStrokes, type Stroke } from './strokes'

// r: clockwise turn in whole degrees, 1-359; left out when upright, so boxes saved before turning read the same.
export type GiftSticker = { id: string; x: number; y: number; r?: number }

// The box that create_group, join_group and place_gift take (backend/spec/README.md "선물 입력 형식").
// letter and youtube_id are null when empty, photo_paths is []; at least one of the three must be set.
export type GiftBoxInput = {
  box_color: string
  ribbon_color: string
  stickers: GiftSticker[]
  letter: string | null
  photo_paths: string[]
  youtube_id: string | null
  // BE-17: the drawing on the wrapping, a PNG in bucket gift-faces. update_gift resets it when left out.
  faces?: { front?: string }
}

export type GiftKind = 'designated' | 'manito'

// The three things a box can hold, one tab each in the editor.
export type InsideTab = 'letter' | 'photo' | 'music'

export const PUT_MESSAGE: Record<InsideTab, string> = {
  letter: '편지를 상자에 넣었어요',
  photo: '사진을 상자에 넣었어요',
  music: '음반을 상자에 넣었어요',
}

export type GiftColor = { id: string; label: string; hex: string }

// Ids are stored in gift_boxes, so never rename or remove one; swap only its label, hex or art. A sticker with an
// emoji is one the first build offered and design/art.ts does not draw: boxes saved with it keep it, new ones
// cannot pick it.
export const GIFT_LOOK: {
  box: readonly GiftColor[]
  ribbon: readonly GiftColor[]
  stickers: readonly { id: string; label: string; emoji?: string }[]
} = {
  box: [
    { id: 'red', label: TOSS ? '다홍' : '홀리 레드', hex: TOSS ? '#b3392d' : '#c63428' },
    { id: 'green', label: TOSS ? '솔잎 초록' : '전나무 그린', hex: TOSS ? '#4f7358' : '#1b5e43' },
    { id: 'navy', label: TOSS ? '쪽빛' : '겨울밤 네이비', hex: TOSS ? '#3b5a7c' : '#233d5a' },
    { id: 'ochre', label: TOSS ? '황금 노랑' : '꿀빛 오커', hex: TOSS ? '#d6a03a' : '#c88d32' },
    { id: 'pink', label: TOSS ? '자줏빛' : '멀드와인 플럼', hex: TOSS ? '#7d4456' : '#7a2e46' },
    { id: 'linen', label: TOSS ? '한지' : '눈꽃 아이보리', hex: '#ede6d6' },
  ],
  ribbon: [
    { id: 'gold', label: TOSS ? '금빛' : '골드', hex: TOSS ? '#d6a03a' : '#e6b84c' },
    { id: 'white', label: '아이보리', hex: '#faf6ee' },
    { id: 'red', label: TOSS ? '빨강' : '베리 레드', hex: TOSS ? '#b3392d' : '#d9383a' },
    { id: 'pine', label: TOSS ? '초록' : '포레스트', hex: TOSS ? '#3f5f4d' : '#144533' },
    { id: 'sky', label: TOSS ? '하늘' : '윈터 블루', hex: TOSS ? '#7fa3b5' : '#5b9bd5' },
    { id: 'silver', label: TOSS ? '은빛' : '실버', hex: '#c4cddb' },
  ],
  stickers: [
    { id: 'star', label: TOSS ? '해' : '별' },
    { id: 'ribbon', label: TOSS ? '복주머니' : '리본' },
    { id: 'bell', label: TOSS ? '엽전' : '종' },
    { id: 'holly', label: TOSS ? '매화' : '호랑가시' },
    { id: 'candle', label: TOSS ? '청사초롱' : '촛불' },
    { id: 'mitten', label: TOSS ? '양' : '벙어리장갑' },
    { id: 'candy', label: TOSS ? '윷' : '지팡이 사탕' },
    { id: 'wreath', label: TOSS ? '연' : '리스' },
    { id: 'snowflake', label: '눈꽃', emoji: '❄️' },
    { id: 'heart', label: '하트', emoji: '❤️' },
  ],
}

// A box and ribbon picked together; only the two colors are stored.
export const GIFT_PRESETS: readonly { label: string; box: string; ribbon: string }[] = [
  { label: TOSS ? '다홍' : '산타', box: 'red', ribbon: 'gold' },
  { label: TOSS ? '솔잎' : '전나무', box: 'green', ribbon: TOSS ? 'gold' : 'red' },
  { label: TOSS ? '쪽빛' : '겨울밤', box: 'navy', ribbon: 'white' },
  { label: TOSS ? '황금' : '꿀빛', box: 'ochre', ribbon: TOSS ? 'red' : 'pine' },
  { label: TOSS ? '자줏빛' : '뱅쇼', box: 'pink', ribbon: 'gold' },
  { label: TOSS ? '한지' : '눈꽃', box: 'linen', ribbon: TOSS ? 'red' : 'sky' },
]

// The columns are free text, so a box saved with a retired color still draws.
export const giftColor = (part: 'box' | 'ribbon', id: string): GiftColor =>
  GIFT_LOOK[part].find((c) => c.id === id) ?? GIFT_LOOK[part][0]

// Hex for the SVG art (design/art.ts gift()).
export const giftHex = (part: 'box' | 'ribbon', id: string): string => giftColor(part, id).hex

export const GIFT_STICKER_MAX = 20

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// Where a sticker's centre may be, as fractions of the art: far enough inside the 80x80 box (design/art.ts gift())
// that the whole sticker, 13% wide, sits on the wrapping and clear of the bow.
const onWrapping = ({ id, x, y, r = 0 }: GiftSticker): GiftSticker => {
  const turn = normalTurn(r)
  return { id, x: clamp(x, 0.24, 0.76), y: clamp(y, 0.39, 0.86), ...(turn && { r: turn }) }
}

// Whether a sticker let go at this point was let go over the box: the lid and the body below it.
export const isOverBox = (x: number, y: number): boolean => x >= 0.125 && x <= 0.875 && y >= 0.325 && y <= 0.925

// A tapped sticker lands on the first free spot of the box front and can be moved from there.
export const STICKER_SLOTS: readonly { x: number; y: number }[] = Array.from({ length: GIFT_STICKER_MAX }, (_, i) => ({
  x: Math.round((0.24 + (i % 5) * 0.13) * 100) / 100,
  y: Math.round((0.42 + Math.floor(i / 5) * 0.14) * 100) / 100,
}))

// at: where a dragged sticker was let go; without it the sticker takes a free spot.
export function addSticker(stickers: GiftSticker[], id: string, at?: { x: number; y: number }): GiftSticker[] {
  const spot = at ?? STICKER_SLOTS.find((s) => !stickers.some((t) => t.x === s.x && t.y === s.y))
  return stickers.length >= GIFT_STICKER_MAX || !spot ? stickers : [...stickers, onWrapping({ id, ...spot })]
}

export const moveSticker = (stickers: GiftSticker[], index: number, x: number, y: number): GiftSticker[] =>
  stickers.map((s, i) => (i === index ? onWrapping({ ...s, x, y }) : s))

export const turnSticker = (stickers: GiftSticker[], index: number, r: number): GiftSticker[] =>
  stickers.map((s, i) => (i === index ? onWrapping({ ...s, r }) : s))

// gift_boxes.stickers is jsonb anyone in the group can write; keep only entries of the input shape, and keep each
// on its own box so it cannot be laid over the rest of a screen that draws someone else's box.
export const parseStickers = (json: unknown): GiftSticker[] =>
  Array.isArray(json)
    ? json
        .filter(
          (s): s is GiftSticker =>
            typeof s === 'object' && s !== null &&
            typeof s.id === 'string' && typeof s.x === 'number' && typeof s.y === 'number' &&
            (s.r === undefined || Number.isFinite(s.r)),
        )
        .map(onWrapping)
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
  // face is the drawing already stored; strokes are what was drawn over it since, sent as a new PNG on save.
  face: string | null
  strokes: Stroke[]
}

export const emptyDraft = (): GiftDraft => ({
  boxColor: GIFT_LOOK.box[0].id,
  ribbonColor: GIFT_LOOK.ribbon[0].id,
  stickers: [],
  letter: '',
  photos: [],
  music: null,
  face: null,
  strokes: [],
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
  face: box.faces?.front ?? null,
  strokes: [],
})

// face: the drawing as it will be stored, which differs from draft.face once new strokes are uploaded.
export const toGiftBoxInput = (draft: GiftDraft, face: string | null = draft.face): GiftBoxInput => ({
  box_color: draft.boxColor,
  ribbon_color: draft.ribbonColor,
  stickers: draft.stickers,
  letter: draft.letter.trim() || null,
  photo_paths: draft.photos.flatMap((p) => (p.status === 'ready' ? [p.path] : [])),
  youtube_id: draft.music?.videoId ?? null,
  faces: face ? { front: face } : {},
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
    (box.youtube_id === null || typeof box.youtube_id === 'string') &&
    (box.faces === undefined ||
      (typeof box.faces === 'object' && box.faces !== null && Object.values(box.faces).every((v) => typeof v === 'string')))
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
  manito_box_locked: { message: '이 그룹의 마니또 선물은 지울 수 없어요', settled: true },
  manito_box_required: { message: '마니또 선물을 먼저 만들어 주세요', settled: false },
  not_member: { message: '이 그룹의 멤버가 아니에요', settled: true },
  deadline_passed: { message: '마감됐어요', settled: true },
  group_full: { message: '가득 찼어요', settled: true },
  invite_not_found: { message: '초대 링크를 찾을 수 없어요', settled: true },
  invalid_gift_box: { message: '상자를 다시 꾸며 주세요', settled: false },
  rate_limited: { message: '잠시 후 다시 시도해 주세요', settled: false },
  service_not_open: { message: NOT_OPEN_MESSAGE, settled: false },
  failed: { message: SAVE_FAILURE_MESSAGE.failed, settled: false },
}

export function giftFailure(e: unknown): GiftFailure {
  const code = raisedMessage(e)
  return code && Object.hasOwn(GIFT_FAILURE, code) ? (code as GiftFailure) : 'failed'
}

// F8-10: the entry-mode box survives a reload or a closed tab, kept per user and invite code plus one key per user
// for group create, so another account in the same browser never sees it. Photos are kept as their uploaded paths.
// The drawing is kept as its strokes, since nothing is uploaded until the box is sent.
const ENTRY_PREFIX = 'giftEntry:'
export const entryDraftKey = (userId: string, inviteCode: string | null): string =>
  inviteCode ? `${ENTRY_PREFIX}${userId}:join:${inviteCode}` : `${ENTRY_PREFIX}${userId}:create`

type StoredEntry = { box: GiftBoxInput; musicMeta: GiftMusic['meta']; strokes?: Stroke[] }

const isMusicMeta = (value: unknown): value is GiftMusic['meta'] => {
  const meta = value as GiftMusic['meta'] | undefined
  return meta === null || (typeof meta?.title === 'string' && typeof meta.author === 'string')
}

// Storage that is full or blocked only costs the box its survival across a reload.
export function storeEntryDraft(key: string, draft: GiftDraft): void {
  const entry: StoredEntry = { box: toGiftBoxInput(draft), musicMeta: draft.music?.meta ?? null, strokes: draft.strokes }
  try {
    localStorage.setItem(key, JSON.stringify(entry))
  } catch (e) {
    console.error('entry draft store failed', e)
  }
}

export function loadEntryDraft(key: string): GiftDraft | null {
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredEntry> | null
    if (!isGiftBoxInput(entry?.box) || !isMusicMeta(entry.musicMeta)) return null
    return { ...draftFrom(entry.box, new Map(), entry.musicMeta), strokes: isStrokes(entry.strokes) ? entry.strokes : [] }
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
