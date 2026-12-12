import { expect, test } from 'vitest'
import { esc, gift, house, icon, motif, rng, svgRoot } from './art'

test('the same seed draws the same picture', () => {
  expect(house(7, '#8a2f2a')).toBe(house(7, '#8a2f2a'))
  expect(house(7, '#8a2f2a')).not.toBe(house(8, '#8a2f2a'))
  const a = rng(42)
  const b = rng(42)
  expect([a(), a(), a()]).toEqual([b(), b(), b()])
})

test('a colour or drawing from the database cannot break out of its attribute', () => {
  const attack = '"/><script>alert(1)</script>'
  for (const svg of [gift(attack, attack, 64, 1, attack), house(1, attack), motif('sled', attack)]) {
    expect(svg).not.toContain('<script>')
    expect(svg).toContain(esc(attack))
  }
})

test('a drawing is painted on both the box and the lid', () => {
  expect(gift('#c63428', '#e6b84c', 64, 1, 'data:image/png;base64,AA').match(/<image /g)).toHaveLength(2)
  expect(gift('#c63428', '#e6b84c')).not.toContain('<image')
})

test('svgRoot splits a whole svg and leaves a fragment alone', () => {
  expect(svgRoot(icon.back)).toEqual({
    attrs: {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    },
    inner: '<path d="M15 5l-7 7 7 7"/>',
  })
  expect(svgRoot('<g><path d="M0 0"/></g>')).toBeNull()
})
