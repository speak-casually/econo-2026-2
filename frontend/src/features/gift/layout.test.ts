import { expect, test } from 'vitest'
import { parseLayout, RECORD_COLORS, RECORD_TITLE_MAX, TRAY_BOUNDS } from './layout'

test('anything that is not an object is no layout, so the box draws the old way', () => {
  for (const v of [null, undefined, 'x', 3, [], true]) expect(parseLayout(v)).toBeNull()
})

test('an empty object is a layout with nothing in it', () => {
  expect(parseLayout({})).toEqual({ letter: null, photos: [], record: null })
})

test('a whole layout reads back as written', () => {
  const layout = {
    letter: { paper: 'snow', font: 'jua', size: 20, x: 0.3, y: 0.4, r: -8 },
    photos: [{ frame: 'four', paths: ['u/a.jpg', 'u/b.jpg'], x: 0.7, y: 0.6, r: 6 }],
    record: { color: '#F4A7B9', title: '겨울 노래', x: 0.45, y: 0.7, r: -3 },
  }
  expect(parseLayout(layout)).toEqual(layout)
})

test('unknown paper, font and frame ids, a bad size and a bad color take their defaults', () => {
  const parsed = parseLayout({
    letter: { paper: 'gold', font: 'comic', size: 99, x: 0.5, y: 0.5, r: 0 },
    photos: [{ frame: 'polaroid-xl', paths: ['u/a.jpg'], x: 0.5, y: 0.5, r: 0 }],
    record: { color: 'pink', title: 3, x: 0.5, y: 0.5, r: 0 },
  })
  expect(parsed?.letter).toMatchObject({ paper: 'line', font: 'gowun', size: 28 })
  expect(parsed?.photos[0].frame).toBe('plain')
  expect(parsed?.record).toMatchObject({ color: RECORD_COLORS[0], title: '' })
})

test('malformed photo groups are dropped and the good ones kept', () => {
  const parsed = parseLayout({
    photos: [
      null,
      'x',
      { frame: 'pola' },
      { frame: 'pola', paths: [] },
      { frame: 'pola', paths: [3, null, ''] },
      { frame: 'pola', paths: ['u/a.jpg', 'u/b.jpg'], x: 0.2, y: 0.2, r: 0 },
    ],
  })
  // A polaroid holds one photo, so the second path is cut.
  expect(parsed?.photos).toEqual([{ frame: 'pola', paths: ['u/a.jpg'], x: 0.2, y: 0.2, r: 0 }])
  expect(parseLayout({ photos: 'u/a.jpg' })?.photos).toEqual([])
})

test('positions are clamped to the tray and tilts to 45 degrees; missing ones take a default', () => {
  const parsed = parseLayout({ letter: { x: 5, y: -2, r: 400 }, record: { x: 'left' } })
  expect(parsed?.letter).toMatchObject({ x: TRAY_BOUNDS.x[1], y: TRAY_BOUNDS.y[0], r: 45 })
  const record = parsed?.record
  expect(record && Number.isFinite(record.x) && Number.isFinite(record.y) && Number.isFinite(record.r)).toBe(true)
})

test('a record title is cut to 20 characters by code point', () => {
  const title = parseLayout({ record: { title: `  ${'🎄'.repeat(30)}  ` } })?.record?.title
  expect(Array.from(title ?? '')).toHaveLength(RECORD_TITLE_MAX)
})

test('a stored position at the tray edge is pulled inside the bounds a drag allows', () => {
  expect(parseLayout({ letter: { x: 0.01, y: 0.99, r: 0 } })?.letter).toMatchObject({ x: 0.12, y: 0.85 })
})
