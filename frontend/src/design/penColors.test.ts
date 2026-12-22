import { expect, test } from 'vitest'
import { hexToHsl, hslToHex, keepColor, PEN_COLORS_MAX } from './penColors'

test('a mixed color is added once after the others, changes in place, and is not added when the palette is full', () => {
  expect(keepColor(['#111111'], '#222222', null)).toEqual(['#111111', '#222222'])
  expect(keepColor(['#111111', '#222222'], '#333333', 0)).toEqual(['#333333', '#222222'])
  expect(keepColor(['#111111', '#222222'], '#111111', null)).toEqual(['#111111', '#222222'])
  const full = Array.from({ length: PEN_COLORS_MAX }, (_, i) => `#0000${i.toString().padStart(2, '0')}`)
  expect(keepColor(full, '#ffffff', null)).toEqual(full)
})

test('a color survives the trip through the mixer sliders', () => {
  for (const hex of ['#d9383a', '#1f5a42', '#7fb3d9', '#f3f6fa', '#000000', '#808080']) {
    const back = hslToHex(hexToHsl(hex))
    const near = (a: string, b: string) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 3)
    expect(near(back, hex), `${hex} -> ${back}`).toBe(true)
  }
  expect(hslToHex([0, 100, 50])).toBe('#ff0000')
})
