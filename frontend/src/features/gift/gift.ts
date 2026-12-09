import { raisedMessage } from '../../lib/errors'
import { countChars } from '../../lib/text'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import {
  DEFAULT_SIZE,
  FACES,
  isRecord,
  parseFaces,
  parseSize,
  parseSpot,
  type BoxSize,
  type FaceName,
  type Faces,
  type Spot,
} from './boxShape'
import {
  cutTitle,
  LETTER_SIZE,
  parseLayout,
  RECORD_COLORS,
  slotFor,
  type GiftLayout,
  type LetterFont,
  type LetterPaper,
  type PhotoFrame,
  type Placement,
} from './layout'

export type GiftSticker = { id: string; x: number; y: number }

// The box that create_group, join_group and place_gift take (backend/spec/README.md "선물 입력 형식").
// letter and youtube_id are null when empty, photo_paths is []; at least one of the three must be set.
// The last five come from the six-step flow (FE-19). They may be left out on the wire, a box from before it has
// none, but the input stands for the whole box (update_gift overwrites them with defaults), so toGiftBoxInput
// always sends every one. ribbon_color 'none' is a box with no ribbon.
export type GiftBoxInput = {
  box_color: string
  ribbon_color: string
  stickers: GiftSticker[]
  letter: string | null
  photo_paths: string[]
  youtube_id: string | null
  size?: BoxSize
  // Face name to a gift-faces path.
  faces?: Faces<string> | null
  spot?: Spot | null
  // A gift-photos path, only with a letter.
  letter_drawing_path?: string | null
  layout?: GiftLayout | null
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
    { id: 'white', label: '흰색', swatch: 'bg-gift-white' },
    { id: 'mint', label: '민트', swatch: 'bg-gift-mint' },
    { id: 'kraft', label: '크라프트', swatch: 'bg-gift-kraft' },
  ],
  ribbon: [
    { id: 'gold', label: '금색', swatch: 'bg-gift-gold' },
    { id: 'silver', label: '은색', swatch: 'bg-gift-silver' },
    { id: 'white', label: '흰색', swatch: 'bg-gift-white' },
    { id: 'red', label: '빨강', swatch: 'bg-gift-red' },
    { id: 'brown', label: '갈색', swatch: 'bg-gift-brown' },
    { id: 'cream', label: '크림', swatch: 'bg-gift-cream' },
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

export const NO_RIBBON = 'none'

// Step 1 offers a box and its ribbon as one choice. Nothing is stored for it: a template is the pair of color ids
// it sets, so the table can grow without a migration and a box stays what it was when a template is retired.
export type GiftTemplate = { id: string; label: string; box: string; ribbon: string }

export const TEMPLATES: readonly GiftTemplate[] = [
  { id: 'white', label: '전부 흰색', box: 'white', ribbon: NO_RIBBON },
  { id: 'red', label: '빨간 리본', box: 'white', ribbon: 'red' },
  { id: 'mint', label: '민트에 금빛 리본', box: 'mint', ribbon: 'gold' },
  { id: 'pink', label: '딸기 우유', box: 'pink', ribbon: 'white' },
  { id: 'kraft', label: '크라프트 종이', box: 'kraft', ribbon: 'brown' },
  { id: 'night', label: '밤하늘', box: 'navy', ribbon: 'cream' },
]

// null for a box made before templates, with colors of its own.
export const templateOf = (boxColor: string, ribbonColor: string): GiftTemplate | null =>
  TEMPLATES.find((t) => t.box === boxColor && t.ribbon === ribbonColor) ?? null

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

// What every screen needs to draw a box from outside. faces holds URLs that show each drawing, not storage paths.
export type BoxArt = {
  boxColor: string
  ribbonColor: string
  size: BoxSize
  faces: Faces<string>
  stickers: GiftSticker[]
}

export const GIFT_LETTER_MAX = 1000
export const GIFT_PHOTO_MAX = 5
export const GIFT_PHOTO_EDGE = 1600

// A picked photo has a local preview from the moment it is resized. A stored one has its path and a signed URL,
// or no preview when signing failed.
export type GiftPhoto =
  | { key: string; status: 'uploading'; preview: string }
  | { key: string; status: 'failed'; preview: string; jpeg: Blob }
  | { key: string; status: 'ready'; preview: string | null; path: string }

// A drawing is a PNG made on a canvas. It is uploaded when its step is left or the box is saved, not stroke by
// stroke; until then it is only a blob with a local preview. A stored one has its path and URL, or no URL when
// signing failed (the letter's drawing is in a private bucket).
export type GiftDrawing =
  | { status: 'ready'; path: string; url: string | null }
  | { status: 'pending' | 'uploading' | 'failed'; blob: Blob; url: string }

// Face drawings and the letter's drawing share one upload path; 'letter' goes to gift-photos, the rest to gift-faces.
export type DrawingId = FaceName | 'letter'

// meta is null for a stored song whose title could not be looked up again.
export type GiftMusic = { videoId: string; meta: { title: string; author: string } | null }

export const youtubeThumbnail = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

// A group of photos that share a frame and a place in the box: one for a polaroid, up to four for a photo strip.
export type PhotoGroup = { key: string; frame: PhotoFrame; photos: GiftPhoto[]; at: Placement }

export type LetterStyle = { paper: LetterPaper; font: LetterFont; size: number }

export type GiftDraft = {
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  size: BoxSize
  faces: Faces<GiftDrawing>
  // null leaves the box to the house's auto layout.
  spot: Spot | null
  letter: string
  letterStyle: LetterStyle
  letterDrawing: GiftDrawing | null
  letterAt: Placement
  photoGroups: PhotoGroup[]
  music: GiftMusic | null
  // The disc a song is shown as. The title is empty until the sender types one.
  record: { color: string; title: string; at: Placement }
}

// How many things lie in the box. The next one added takes the next place in the tray.
export const itemCount = (draft: GiftDraft): number =>
  (draft.letter.trim() ? 1 : 0) + draft.photoGroups.length + (draft.music ? 1 : 0)

export function draftArt(draft: GiftDraft): BoxArt {
  const faces: Faces<string> = {}
  for (const { id } of FACES) {
    const url = draft.faces[id]?.url
    if (url) faces[id] = url
  }
  return { boxColor: draft.boxColor, ribbonColor: draft.ribbonColor, size: draft.size, faces, stickers: draft.stickers }
}

export const draftPhotos = (draft: GiftDraft): GiftPhoto[] => draft.photoGroups.flatMap((g) => g.photos)

export const emptyDraft = (): GiftDraft => ({
  boxColor: TEMPLATES[1].box,
  ribbonColor: TEMPLATES[1].ribbon,
  stickers: [],
  size: DEFAULT_SIZE,
  faces: {},
  spot: null,
  letter: '',
  letterStyle: { paper: 'line', font: 'gowun', size: LETTER_SIZE.default },
  letterDrawing: null,
  letterAt: slotFor(0),
  photoGroups: [],
  music: null,
  record: { color: RECORD_COLORS[0], title: '', at: slotFor(2) },
})

export function applyTemplate(draft: GiftDraft, id: string): GiftDraft {
  const t = TEMPLATES.find((x) => x.id === id)
  return t ? { ...draft, boxColor: t.box, ribbonColor: t.ribbon } : draft
}

const storedDrawing = (path: string, previews: ReadonlyMap<string, string>): GiftDrawing => ({
  status: 'ready',
  path,
  url: previews.get(path) ?? null,
})

// Keeps stored ids this build does not know, so editing only the letter does not repaint the box. previews maps a
// stored path (photo, face or letter drawing) to a URL that shows it. Every part a box from before the six steps
// lacks gets its default, and the layout is read through parseLayout, which drops what it cannot use.
export function draftFrom(
  box: GiftBoxInput,
  previews: ReadonlyMap<string, string> = new Map(),
  musicMeta: GiftMusic['meta'] = null,
): GiftDraft {
  const layout = parseLayout(box.layout)
  const fresh = emptyDraft()
  const photo = (path: string): GiftPhoto => ({ key: path, status: 'ready', path, preview: previews.get(path) ?? null })

  // The layout groups the photos; a path it does not name (an old box) lies loose as a plain photo.
  const stored = new Set(box.photo_paths)
  const used = new Set<string>()
  const photoGroups: PhotoGroup[] = []
  for (const g of layout?.photos ?? []) {
    const paths = g.paths.filter((p) => stored.has(p) && !used.has(p))
    if (paths.length === 0) continue
    paths.forEach((p) => used.add(p))
    photoGroups.push({ key: `group:${photoGroups.length}`, frame: g.frame, photos: paths.map(photo), at: { x: g.x, y: g.y, r: g.r } })
  }
  for (const path of box.photo_paths) {
    if (used.has(path)) continue
    used.add(path)
    photoGroups.push({ key: `group:${photoGroups.length}`, frame: 'plain', photos: [photo(path)], at: slotFor(photoGroups.length + 1) })
  }

  const faces: Faces<GiftDrawing> = {}
  for (const [face, path] of Object.entries(parseFaces(box.faces)) as [FaceName, string][]) faces[face] = storedDrawing(path, previews)

  const { letter, record } = layout ?? { letter: null, record: null }
  return {
    boxColor: box.box_color,
    ribbonColor: box.ribbon_color,
    stickers: box.stickers,
    size: parseSize(box.size),
    faces,
    spot: parseSpot(box.spot),
    letter: box.letter ?? '',
    letterStyle: letter ? { paper: letter.paper, font: letter.font, size: letter.size } : fresh.letterStyle,
    letterDrawing: typeof box.letter_drawing_path === 'string' && box.letter_drawing_path ? storedDrawing(box.letter_drawing_path, previews) : null,
    letterAt: letter ? { x: letter.x, y: letter.y, r: letter.r } : fresh.letterAt,
    photoGroups,
    music: box.youtube_id ? { videoId: box.youtube_id, meta: musicMeta } : null,
    record: record
      ? { color: record.color, title: record.title, at: { x: record.x, y: record.y, r: record.r } }
      // A box from before layouts shows its song under the song's own name.
      : { ...fresh.record, title: cutTitle(musicMeta?.title ?? '') },
  }
}

// Only what is uploaded goes in the box; a drawing or photo still on its way is left out until it lands.
export function toGiftBoxInput(draft: GiftDraft): GiftBoxInput {
  const letter = draft.letter.trim() || null
  const photos = draft.photoGroups.map((g) => ({ g, paths: g.photos.flatMap((p) => (p.status === 'ready' ? [p.path] : [])) }))
  const faces: Faces<string> = {}
  for (const { id } of FACES) {
    const drawing = draft.faces[id]
    if (drawing?.status === 'ready') faces[id] = drawing.path
  }
  // A letter's paper and drawing mean nothing without its text, and the backend refuses a drawing alone.
  const drawing = letter && draft.letterDrawing?.status === 'ready' ? draft.letterDrawing.path : null
  return {
    box_color: draft.boxColor,
    ribbon_color: draft.ribbonColor,
    stickers: draft.stickers,
    letter,
    photo_paths: photos.flatMap((p) => p.paths),
    youtube_id: draft.music?.videoId ?? null,
    size: draft.size,
    faces,
    spot: draft.spot,
    letter_drawing_path: drawing,
    layout: {
      letter: letter ? { ...draft.letterStyle, ...draft.letterAt } : null,
      photos: photos.filter((p) => p.paths.length > 0).map(({ g, paths }) => ({ frame: g.frame, paths, ...g.at })),
      record: draft.music ? { color: draft.record.color, title: cutTitle(draft.record.title.trim()), ...draft.record.at } : null,
    },
  }
}

export type GiftProblem = 'empty' | 'letter_too_long' | 'too_many_photos'

export function validateGift(input: GiftBoxInput): GiftProblem | null {
  const letter = input.letter?.trim() ?? ''
  if (!letter && input.photo_paths.length === 0 && !input.youtube_id) return 'empty'
  if (countChars(letter) > GIFT_LETTER_MAX) return 'letter_too_long'
  return input.photo_paths.length > GIFT_PHOTO_MAX ? 'too_many_photos' : null
}

// Why the send button is off. A photo or drawing still uploading or failed would otherwise drop out of the box unseen.
// A drawing that failed is not listed: saving uploads it again.
export type DraftProblem = GiftProblem | 'photo_uploading' | 'photo_failed' | 'drawing_uploading'

export const drawingsOf = (draft: GiftDraft): { id: DrawingId; slot: GiftDrawing }[] => [
  ...FACES.flatMap(({ id }) => {
    const slot = draft.faces[id]
    return slot ? [{ id, slot }] : []
  }),
  ...(draft.letterDrawing ? [{ id: 'letter' as const, slot: draft.letterDrawing }] : []),
]

export function draftProblem(draft: GiftDraft): DraftProblem | null {
  const photos = draftPhotos(draft)
  if (photos.some((p) => p.status === 'uploading')) return 'photo_uploading'
  if (photos.some((p) => p.status === 'failed')) return 'photo_failed'
  if (drawingsOf(draft).some((d) => d.slot.status === 'uploading')) return 'drawing_uploading'
  return validateGift(toGiftBoxInput(draft))
}

export const DRAFT_PROBLEM_MESSAGE: Record<DraftProblem, string> = {
  empty: '편지, 사진, 음반 중 하나는 넣어 주세요',
  letter_too_long: `편지는 ${GIFT_LETTER_MAX}자까지 쓸 수 있어요`,
  too_many_photos: `사진은 ${GIFT_PHOTO_MAX}장까지 넣을 수 있어요`,
  photo_uploading: '사진을 올리는 중이에요',
  photo_failed: '올리지 못한 사진을 다시 올리거나 지워 주세요',
  drawing_uploading: '그림을 올리는 중이에요',
}

export function withDrawing(draft: GiftDraft, id: DrawingId, slot: GiftDrawing | null): GiftDraft {
  if (id === 'letter') return { ...draft, letterDrawing: slot }
  const faces = { ...draft.faces }
  if (slot) faces[id] = slot
  else delete faces[id]
  return { ...draft, faces }
}

type Unsent = Extract<GiftDrawing, { blob: Blob }>

// What to send now: every drawing drawn and not yet stored, a failed one again. They are marked uploading in the
// draft that comes back so the screen shows it and a second call does not send them twice.
// withLetter false leaves the letter's drawing for the save; moving between steps sends the faces only.
export function startUploads(draft: GiftDraft, withLetter = true): { draft: GiftDraft; todo: { id: DrawingId; slot: Unsent }[] } {
  const todo = drawingsOf(draft).flatMap(({ id, slot }) =>
    (slot.status === 'pending' || slot.status === 'failed') && (withLetter || id !== 'letter') ? [{ id, slot }] : [],
  )
  return { todo, draft: todo.reduce((d, { id, slot }) => withDrawing(d, id, { ...slot, status: 'uploading' }), draft) }
}

export type UploadResult = { id: DrawingId; slot: Unsent; path: string | null }

// A drawing that was redrawn or taken off while it went up keeps its newer self; the old upload is just orphaned.
export function applyUploads(draft: GiftDraft, results: UploadResult[]): GiftDraft {
  return results.reduce((d, { id, slot, path }) => {
    const now = id === 'letter' ? d.letterDrawing : d.faces[id]
    if (!now || now.status === 'ready' || now.blob !== slot.blob) return d
    return withDrawing(d, id, path ? { status: 'ready', path, url: now.url } : { ...now, status: 'failed' })
  }, draft)
}

// Router state passes through structured clone and back from Kakao's consent screen, so check it before use. Only
// the outer shape is checked; the layout, faces and size are parsed when the draft is made.
export const isGiftBoxInput = (value: unknown): value is GiftBoxInput => {
  const box = value as GiftBoxInput | null
  const nullOr = (v: unknown, ok: (x: unknown) => boolean) => v === undefined || v === null || ok(v)
  return (
    typeof box?.box_color === 'string' &&
    typeof box.ribbon_color === 'string' &&
    Array.isArray(box.stickers) &&
    parseStickers(box.stickers).length === box.stickers.length &&
    (box.letter === null || typeof box.letter === 'string') &&
    Array.isArray(box.photo_paths) &&
    box.photo_paths.every((p) => typeof p === 'string') &&
    (box.youtube_id === null || typeof box.youtube_id === 'string') &&
    (box.size === undefined || isRecord(box.size)) &&
    nullOr(box.faces, isRecord) &&
    nullOr(box.spot, isRecord) &&
    nullOr(box.letter_drawing_path, (v) => typeof v === 'string') &&
    nullOr(box.layout, isRecord)
  )
}

// Codes from the backend error table that a gift save, or a create or join carrying a box, can raise, and the
// one failure of the save's own upload step.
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
  | 'drawing_failed'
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
  // Not from the backend: a drawing that would not upload before the save.
  drawing_failed: { message: '그림을 올리지 못했어요. 다시 시도해 주세요', settled: false },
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

// faceUrl shows a stored face drawing (they are public), so the faces drawn before the reload still show.
export function loadEntryDraft(key: string, faceUrl: (path: string) => string): GiftDraft | null {
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<StoredEntry> | null
    if (!isGiftBoxInput(entry?.box) || !isMusicMeta(entry.musicMeta)) return null
    const faces = Object.values(parseFaces(entry.box.faces)).map((path) => [path, faceUrl(path)] as const)
    return draftFrom(entry.box, new Map(faces), entry.musicMeta)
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
