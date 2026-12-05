import { expect, test } from 'vitest'
import {
  boxGeometry,
  bodyFaces,
  clampSpot,
  DEFAULT_SIZE,
  heldPose,
  lidFaces,
  lidKeyframes,
  parseFaces,
  parseSize,
  parseSpot,
  resolveSpots,
  spotFrom,
} from './boxShape'

test('a size is clamped to 80..200 and rounded, side by side', () => {
  expect(parseSize({ w: 120, d: 90, h: 200 })).toEqual({ w: 120, d: 90, h: 200 })
  expect(parseSize({ w: 10, d: 999, h: 100.6 })).toEqual({ w: 80, d: 200, h: 101 })
})

test('a size that is missing or malformed falls back to the default, one side at a time', () => {
  expect(parseSize(undefined)).toEqual(DEFAULT_SIZE)
  expect(parseSize('big')).toEqual(DEFAULT_SIZE)
  expect(parseSize([1, 2, 3])).toEqual(DEFAULT_SIZE)
  expect(parseSize({ w: '120', d: null, h: NaN })).toEqual(DEFAULT_SIZE)
  expect(parseSize({ w: 90 })).toEqual({ ...DEFAULT_SIZE, w: 90 })
})

test('faces keep the five known names with a path, and nothing else', () => {
  expect(parseFaces({ front: 'u/a.png', top: 'u/b.png', bottom: 'u/c.png', left: 5, right: '', back: null })).toEqual({
    front: 'u/a.png',
    top: 'u/b.png',
  })
  expect(parseFaces(null)).toEqual({})
  expect(parseFaces(['u/a.png'])).toEqual({})
})

test('a spot is clamped into the floor band; one half alone, or no numbers, means auto layout', () => {
  expect(parseSpot({ x: 0.5, y: 0.5 })).toEqual({ x: 0.5, y: 0.5 })
  expect(parseSpot({ x: -3, y: 9 })).toEqual(clampSpot({ x: 0, y: 1 }))
  expect(clampSpot({ x: 0, y: 1 })).toEqual({ x: 0.08, y: 0.95 })
  expect(parseSpot({ x: 0.5 })).toBeNull()
  expect(parseSpot({ x: '0.5', y: 0.5 })).toBeNull()
  expect(parseSpot(null)).toBeNull()
  expect(spotFrom(0.4, null)).toBeNull()
  expect(spotFrom(0.4, 0.6)).toEqual({ x: 0.4, y: 0.6 })
})

test('boxes without a spot take the auto places in order and leave placed ones alone', () => {
  const placed = { spot: { x: 0.5, y: 0.5 } }
  const spots = resolveSpots([{ spot: null }, placed, { spot: null }])
  expect(spots[1]).toEqual({ x: 0.5, y: 0.5 })
  expect(spots[0]).not.toEqual(spots[2])
  expect(resolveSpots([{ spot: null }, { spot: null }])).toEqual([spots[0], spots[2]])
  // More boxes than places wrap around instead of failing.
  expect(resolveSpots(Array.from({ length: 20 }, () => ({ spot: null })))).toHaveLength(20)
})

test('the box is built from ten body faces and six lid faces, and its drawings go on the five outer ones', () => {
  const g = boxGeometry({ w: 150, d: 120, h: 100 }, 1)
  expect(bodyFaces(g)).toHaveLength(10)
  expect(lidFaces(g)).toHaveLength(6)
  const art = [...bodyFaces(g), ...lidFaces(g)].flatMap((f) => (f.art ? [f.art] : [])).sort()
  expect(art).toEqual(['back', 'front', 'left', 'right', 'top'])
})

test('the lid closes from held up to its resting place, at any scale', () => {
  for (const scale of [0.3, 1]) {
    const g = boxGeometry({ w: 150, d: 120, h: 100 }, scale)
    const frames = lidKeyframes(g)
    expect(frames.map((f) => f.offset)).toEqual([0, 0.45, 0.78, 0.9, 1])
    // The last frame is the lid's own base transform with no tilt, so ending there looks like the closed box.
    expect(frames.at(-1)?.transform).toContain(g.base)
    expect(frames.at(-1)?.transform).toContain('rotateZ(0deg) rotateX(0deg)')
    expect(frames[0].transform).toContain(`translate3d(${heldPose(g.size).x * scale}px,`)
  }
})
