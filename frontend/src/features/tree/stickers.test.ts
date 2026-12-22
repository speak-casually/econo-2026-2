import { expect, test } from 'vitest'
import { addSticker, moveSticker, parseStickers, removeSticker, STICKER_MAX, turnSticker, type CardSticker } from './stickers'

const star: CardSticker = { id: 'star', x: 0.5, y: 0.5 }

test('a sticker past the twentieth is refused and the list stays as it was', () => {
  let list: CardSticker[] = []
  for (let i = 0; i < STICKER_MAX; i++) {
    const added = addSticker(list, star)
    expect(added.full).toBe(false)
    list = added.list
  }
  expect(list).toHaveLength(20)
  expect(addSticker(list, { id: 'bell', x: 0.1, y: 0.1 })).toEqual({ list, full: true })
})

test('a sticker dragged off the card stops at its edge', () => {
  const list = [star, { ...star, id: 'bell' as const }]
  expect(moveSticker(list, 1, 1.4, -0.2)).toEqual([star, { id: 'bell', x: 1, y: 0 }])
  expect(moveSticker(list, 0, 0.25, 0.75)[0]).toEqual({ id: 'star', x: 0.25, y: 0.75 })
  expect(addSticker([], { id: 'star', x: 7, y: -1 }).list).toEqual([{ id: 'star', x: 1, y: 0 }])
})

test('removing takes only the sticker pressed', () => {
  const list: CardSticker[] = [star, { id: 'bell', x: 0, y: 0 }, { id: 'holly', x: 1, y: 1 }]
  expect(removeSticker(list, 1).map((s) => s.id)).toEqual(['star', 'holly'])
})

test('stored stickers keep only drawable entries, inside the card, twenty at most', () => {
  expect(parseStickers([{ id: 'star', x: 0.5, y: 0.1 }])).toEqual([{ id: 'star', x: 0.5, y: 0.1 }])
  expect(
    parseStickers([
      { id: 'star', x: 2, y: -3 },
      { id: 'retired', x: 0.5, y: 0.5 },
      { id: 'bell', x: '0.5', y: 0.5 },
      { id: 'bell', x: Number.NaN, y: 0.5 },
      null,
      'star',
    ]),
  ).toEqual([{ id: 'star', x: 1, y: 0 }])
  expect(parseStickers(Array.from({ length: 30 }, () => star))).toHaveLength(20)
  expect(parseStickers({ id: 'star' })).toEqual([])
  expect(parseStickers(null)).toEqual([])
})

test('a card sticker turns all the way round, keeps its turn when moved, and keeps it through a save', () => {
  const list: CardSticker[] = [{ id: 'star', x: 0.5, y: 0.5 }]
  expect(turnSticker(list, 0, 90)).toEqual([{ id: 'star', x: 0.5, y: 0.5, r: 90 }])
  expect(turnSticker(list, 0, -30)[0].r).toBe(330)
  expect(turnSticker(turnSticker(list, 0, 45), 0, 360)).toEqual(list)
  expect(moveSticker(turnSticker(list, 0, 45), 0, 0.2, 0.3)[0]).toEqual({ id: 'star', x: 0.2, y: 0.3, r: 45 })
  expect(parseStickers([{ id: 'star', x: 0.5, y: 0.5, r: 45.4 }, { id: 'bell', x: 0.5, y: 0.5, r: 'x' }])).toEqual([
    { id: 'star', x: 0.5, y: 0.5, r: 45 },
  ])
})
