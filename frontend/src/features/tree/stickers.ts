import { TOSS } from '../../lib/toss'
import { normalTurn } from '../../design/turn'

// Ids are stored in tree_cards.stickers, so never rename or remove one; the art for each is sticker() in design/art.ts.
export const CARD_STICKERS = [
  { id: 'star', label: TOSS ? '해' : '별' },
  { id: 'ribbon', label: TOSS ? '복주머니' : '리본' },
  { id: 'bell', label: TOSS ? '엽전' : '종' },
  { id: 'holly', label: TOSS ? '매화' : '호랑가시' },
  { id: 'candle', label: TOSS ? '청사초롱' : '촛불' },
  { id: 'mitten', label: TOSS ? '양' : '벙어리장갑' },
  { id: 'candy', label: TOSS ? '윷' : '지팡이 사탕' },
  { id: 'wreath', label: TOSS ? '연' : '리스' },
] as const

export type StickerId = (typeof CARD_STICKERS)[number]['id']

// x and y are the sticker's centre as a fraction of the card's width and height, 0 to 1. r: clockwise turn in whole
// degrees, 1-359; left out when upright, so cards saved before turning read the same.
export type CardSticker = { id: StickerId; x: number; y: number; r?: number }

export const STICKER_MAX = 20
export const STICKER_FULL_MESSAGE = `스티커는 ${STICKER_MAX}개까지 붙일 수 있어요`

const clamp = (n: number) => Math.min(1, Math.max(0, n))

export const stickerLabel = (id: StickerId): string => CARD_STICKERS.find((s) => s.id === id)!.label

// full: the card already had the most it can hold and the list comes back unchanged.
export function addSticker(list: CardSticker[], sticker: CardSticker): { list: CardSticker[]; full: boolean } {
  if (list.length >= STICKER_MAX) return { list, full: true }
  return { list: [...list, { id: sticker.id, x: clamp(sticker.x), y: clamp(sticker.y) }], full: false }
}

export const moveSticker = (list: CardSticker[], index: number, x: number, y: number): CardSticker[] =>
  list.map((s, i) => (i === index ? { ...s, x: clamp(x), y: clamp(y) } : s))

export const turnSticker = (list: CardSticker[], index: number, r: number): CardSticker[] =>
  list.map((s, i) => (i !== index ? s : withTurn({ id: s.id, x: s.x, y: s.y }, r)))

const withTurn = (s: CardSticker, r: number): CardSticker => (normalTurn(r) ? { ...s, r: normalTurn(r) } : s)

export const removeSticker = (list: CardSticker[], index: number): CardSticker[] => list.filter((_, i) => i !== index)

const isStickerId = (id: unknown): id is StickerId => CARD_STICKERS.some((s) => s.id === id)

// tree_cards.stickers is jsonb anyone signed in can write. Keeps what this build can draw, inside the card.
export function parseStickers(json: unknown): CardSticker[] {
  if (!Array.isArray(json)) return []
  return json
    .flatMap((s: unknown): CardSticker[] => {
      if (typeof s !== 'object' || s === null) return []
      const { id, x, y, r } = s as Record<string, unknown>
      return isStickerId(id) && typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) &&
        (r === undefined || (typeof r === 'number' && Number.isFinite(r)))
        ? [withTurn({ id, x: clamp(x), y: clamp(y) }, r ?? 0)]
        : []
    })
    .slice(0, STICKER_MAX)
}
