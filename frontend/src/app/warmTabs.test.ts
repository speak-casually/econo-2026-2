import { expect, test } from 'vitest'
import { picturesIn } from './warmTabs'

test('picturesIn finds card drawings and avatars, a screenful at most', () => {
  const card = (i: number) => ({ id: `c${i}`, drawingPath: i % 2 ? `d${i}.webp` : null, author: { nickname: 'n', avatarPath: `a${i}.webp` } })
  const urls = picturesIn({ cards: Array.from({ length: 20 }, (_, i) => card(i)), at: new Date() })
  expect(urls).toHaveLength(12)
  expect(urls[0]).toMatch(/\/avatars\/a0\.webp$/)
  expect(urls[1]).toMatch(/\/d1\.webp$/)
  expect(picturesIn(null)).toEqual([])
})
