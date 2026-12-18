import { expect, test } from 'vitest'
import { emptySlotNote, hangCards, sparkleLevel, TREE, TREE_CARD_LIMIT, TREE_SLOTS } from './tree'

test('an empty slot tells a guest to sign in, a member with no card to hang one, and one with a card that it is hung', () => {
  expect(emptySlotNote(false, false, false)?.action).toBe('로그인하고 카드 걸기')
  expect(emptySlotNote(true, false, false)).toEqual({ text: '이 자리에 내 카드를 걸 수 있어요. 한 사람당 한 장이에요.', action: '카드 걸기' })
  expect(emptySlotNote(true, true, false)?.text).toContain('이미 트리에 걸려 있어요')
  expect(emptySlotNote(true, true, false)?.action).toBe('내 카드 보기')
})

test('after the tree deadline an empty slot offers nothing to hang, and still tells me my card is up', () => {
  expect(emptySlotNote(false, false, true)).toBeNull()
  expect(emptySlotNote(true, false, true)).toBeNull()
  expect(emptySlotNote(true, true, true)?.action).toBe('내 카드 보기')
})

test.each([
  [0, 0],
  [4, 0],
  [5, 1],
  [19, 1],
  [20, 2],
  [49, 2],
  [50, 3],
  [999, 3],
])('sparkleLevel(%i) = %i', (likes, level) => expect(sparkleLevel(likes)).toBe(level))

test('the tree has a slot inside the frame for each card it shows', () => {
  expect(TREE.slots.length).toBeGreaterThanOrEqual(TREE_CARD_LIMIT)
  expect(new Set(TREE.slots.map(({ x, y }) => `${x},${y}`)).size).toBe(TREE.slots.length)
  for (const { x, y } of TREE.slots) {
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(100)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(100)
  }
})

test('every card hangs on its own slot and the rest stay empty', () => {
  const cards = Array.from({ length: 42 }, (_, i) => `card-${i}`)
  const slots = hangCards(cards)
  expect(slots).toHaveLength(TREE_CARD_LIMIT)
  expect(slots.filter((s) => s !== null).sort()).toEqual([...cards].sort())
  expect(slots.filter((s) => s === null)).toHaveLength(8)
})

test('a few cards spread over the tree instead of bunching at the top', () => {
  const ys = hangCards([1, 2, 3, 4, 5, 6]).flatMap((card, i) => (card === null ? [] : [TREE_SLOTS[i].y]))
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(150)
})

test('cards past the last slot are left off', () => {
  const slots = hangCards(Array.from({ length: 60 }, (_, i) => i))
  expect(slots.every((s) => s !== null && s < TREE_CARD_LIMIT)).toBe(true)
})
