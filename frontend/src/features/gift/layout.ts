import { isRecord } from './boxShape'

// How the things inside a box are dressed and laid out (gift_box_contents.layout, jsonb). The server only checks
// that it is an object under 8KB, so every field is read defensively here: a box saved by an older or newer build
// still opens, with defaults where a field is missing or unknown.

// Where an item lies in the top-down tray: fractions of the tray, and a tilt in degrees.
export type Placement = { x: number; y: number; r: number }

export const TRAY_BOUNDS = { x: [0.12, 0.88], y: [0.15, 0.85] } as const
export const TILT_MAX = 45

// Items added one after another take these places in turn, so a new one never lands on the last.
const SLOTS: readonly Placement[] = [
  { x: 0.3, y: 0.4, r: -8 },
  { x: 0.68, y: 0.62, r: 6 },
  { x: 0.45, y: 0.7, r: -3 },
  { x: 0.74, y: 0.32, r: 10 },
  { x: 0.25, y: 0.72, r: -5 },
]

export const slotFor = (n: number): Placement => SLOTS[n % SLOTS.length]

// Paper backgrounds are CSS strings (gradients), so they live here as data like the sticker emoji do.
export const LETTER_PAPERS = [
  { id: 'line', label: '줄 노트', background: 'repeating-linear-gradient(#FFFDF6 0 29px,#CFE3F5 29px 30px)' },
  { id: 'snow', label: '눈 오는 밤', background: 'radial-gradient(circle at 20% 15%,#fff 2px,transparent 3px) 0 0/48px 48px,#DCE9F7' },
  {
    id: 'check',
    label: '체크',
    background:
      'repeating-linear-gradient(90deg,rgba(224,72,95,.12) 0 14px,transparent 14px 28px),repeating-linear-gradient(rgba(224,72,95,.12) 0 14px,#FFF7F8 14px 28px)',
  },
] as const

export type LetterPaper = (typeof LETTER_PAPERS)[number]['id']

export const LETTER_FONTS = [
  { id: 'gowun', label: '고운돋움', family: "'Gowun Dodum', sans-serif" },
  { id: 'jua', label: '주아', family: "'Jua', sans-serif" },
  { id: 'gaegu', label: '개구', family: "'Gaegu', cursive" },
  { id: 'pen', label: '나눔손글씨 펜', family: "'Nanum Pen Script', cursive" },
] as const

export type LetterFont = (typeof LETTER_FONTS)[number]['id']

export const paperOf = (id: LetterPaper) => LETTER_PAPERS.find((p) => p.id === id) ?? LETTER_PAPERS[0]
export const fontFamily = (id: LetterFont): string => (LETTER_FONTS.find((f) => f.id === id) ?? LETTER_FONTS[0]).family

export const LETTER_SIZE = { min: 14, max: 28, default: 18 } as const

// The four web fonts are loaded the first time a letter is drawn, not for every page.
export const LETTER_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Gaegu&family=Gowun+Dodum&family=Jua&family=Nanum+Pen+Script&display=swap'

export const PHOTO_FRAMES = [
  { id: 'pola', label: '폴라로이드', hint: '1장', photos: 1 },
  { id: 'four', label: '인생네컷', hint: '4장', photos: 4 },
  { id: 'plain', label: '그대로', hint: '기프티콘', photos: 1 },
] as const

export type PhotoFrame = (typeof PHOTO_FRAMES)[number]['id']

export const frameCapacity = (frame: PhotoFrame): number => PHOTO_FRAMES.find((f) => f.id === frame)?.photos ?? 1

export const RECORD_COLORS = ['#F4A7B9', '#FBE7A1', '#CDBDF2', '#9ED8C3'] as const
export const RECORD_TITLE_MAX = 20

export type LayoutLetter = Placement & { paper: LetterPaper; font: LetterFont; size: number }
export type LayoutPhoto = Placement & { frame: PhotoFrame; paths: string[] }
export type LayoutRecord = Placement & { color: string; title: string }

export type GiftLayout = { letter: LayoutLetter | null; photos: LayoutPhoto[]; record: LayoutRecord | null }

const num = (value: unknown, lo: number, hi: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback

const oneOf = <T extends string>(options: readonly { id: T }[], value: unknown, fallback: T): T =>
  options.find((o) => o.id === value)?.id ?? fallback

export const parsePlacement = (json: Record<string, unknown>, fallback: Placement): Placement => ({
  x: num(json.x, ...TRAY_BOUNDS.x, fallback.x),
  y: num(json.y, ...TRAY_BOUNDS.y, fallback.y),
  r: num(json.r, -TILT_MAX, TILT_MAX, fallback.r),
})

export const cutTitle = (title: string): string => Array.from(title).slice(0, RECORD_TITLE_MAX).join('')

const HEX = /^#[0-9a-f]{6}$/i

// null when the stored value is no object at all (a box from before layouts); callers then draw the plain way.
// Inside an object a malformed entry is dropped and a malformed field takes its default.
export function parseLayout(json: unknown): GiftLayout | null {
  if (!isRecord(json)) return null
  const letter = isRecord(json.letter)
    ? {
        ...parsePlacement(json.letter, slotFor(0)),
        paper: oneOf(LETTER_PAPERS, json.letter.paper, 'line'),
        font: oneOf(LETTER_FONTS, json.letter.font, 'gowun'),
        size: Math.round(num(json.letter.size, LETTER_SIZE.min, LETTER_SIZE.max, LETTER_SIZE.default)),
      }
    : null
  const photos = (Array.isArray(json.photos) ? json.photos : []).flatMap((entry, i): LayoutPhoto[] => {
    if (!isRecord(entry) || !Array.isArray(entry.paths)) return []
    const frame = oneOf(PHOTO_FRAMES, entry.frame, 'plain')
    const paths = entry.paths.filter((p): p is string => typeof p === 'string' && p !== '').slice(0, frameCapacity(frame))
    return paths.length > 0 ? [{ ...parsePlacement(entry, slotFor(i + 1)), frame, paths }] : []
  })
  const record = isRecord(json.record)
    ? {
        ...parsePlacement(json.record, slotFor(2)),
        color: typeof json.record.color === 'string' && HEX.test(json.record.color) ? json.record.color : RECORD_COLORS[0],
        title: typeof json.record.title === 'string' ? cutTitle(json.record.title.trim()) : '',
      }
    : null
  return { letter, photos, record }
}
