import { expect, test } from 'vitest'
import { sparkleLevel, TREE_SLOTS } from './tree'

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

test('the tree has a slot inside the frame for each of 50 cards', () => {
  expect(TREE_SLOTS.length).toBeGreaterThanOrEqual(50)
  expect(new Set(TREE_SLOTS.map(({ x, y }) => `${x},${y}`)).size).toBe(TREE_SLOTS.length)
  for (const { x, y } of TREE_SLOTS) {
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(100)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(100)
  }
})
