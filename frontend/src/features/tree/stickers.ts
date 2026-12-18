// Ids are stored in tree_cards.stickers, so never rename or remove one; the art for each is sticker() in design/art.ts.
export const CARD_STICKERS = [
  { id: 'star', label: '별' },
  { id: 'ribbon', label: '리본' },
  { id: 'bell', label: '종' },
  { id: 'holly', label: '호랑가시' },
  { id: 'candle', label: '촛불' },
  { id: 'mitten', label: '벙어리장갑' },
  { id: 'candy', label: '지팡이 사탕' },
  { id: 'wreath', label: '리스' },
] as const

export type StickerId = (typeof CARD_STICKERS)[number]['id']

// x and y are the sticker's centre as a fraction of the card's width and height, 0 to 1.
export type CardSticker = { id: StickerId; x: number; y: number }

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

export const removeSticker = (list: CardSticker[], index: number): CardSticker[] => list.filter((_, i) => i !== index)

const isStickerId = (id: unknown): id is StickerId => CARD_STICKERS.some((s) => s.id === id)

// tree_cards.stickers is jsonb anyone signed in can write. Keeps what this build can draw, inside the card.
export function parseStickers(json: unknown): CardSticker[] {
  if (!Array.isArray(json)) return []
  return json
    .flatMap((s: unknown): CardSticker[] => {
      if (typeof s !== 'object' || s === null) return []
      const { id, x, y } = s as Record<string, unknown>
      return isStickerId(id) && typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)
        ? [{ id, x: clamp(x), y: clamp(y) }]
        : []
    })
    .slice(0, STICKER_MAX)
}
