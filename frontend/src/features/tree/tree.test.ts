import { expect, test } from 'vitest'
import { hangCards, sparkleLevel, TREE, TREE_CARD_LIMIT, TREE_SLOTS } from './tree'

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
