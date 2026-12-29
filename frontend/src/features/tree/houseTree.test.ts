import { expect, test } from 'vitest'
import { hungFor, keepHung, TREE_PLACES } from './houseTree'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`)
const on = (hung: (string | null)[]) => hung.filter((id) => id !== null)

test('every card hangs until the tree is full, then as many as there are places, none twice', () => {
  expect(on(keepHung([], []))).toEqual([])
  expect(on(keepHung([], ids(8))).sort()).toEqual(ids(8))
  const many = on(keepHung([], ids(30)))
  expect(many).toHaveLength(TREE_PLACES.length)
  expect(new Set(many).size).toBe(many.length)
})

test('which cards hang is random once there are more than places', () => {
  expect(keepHung([], ids(30), () => 0)).toEqual(ids(8))
  expect(keepHung([], ids(30), () => 0.999)).toContain('c29')
})

test('a refresh leaves hanging cards in place and gives the place of a gone card to another', () => {
  const hung = keepHung([], ids(9))
  const left = ids(9).filter((id) => id !== hung[2])
  const next = keepHung(hung, left)
  expect(next.filter((_, i) => i !== 2)).toEqual(hung.filter((_, i) => i !== 2))
  expect(left).toContain(next[2])
  expect(hung).not.toContain(next[2])
})

test('a new card takes an empty place without moving the others', () => {
  const hung = keepHung([], ids(3))
  expect(on(keepHung(hung, ['new', ...ids(3)]))).toEqual([...on(hung), 'new'])
})

test('the same visit finds the same tree', () => {
  const first = hungFor('visit-1', ids(30))
  expect(hungFor('visit-1', ids(30))).toEqual(first)
})
