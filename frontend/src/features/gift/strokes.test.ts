import { expect, test } from 'vitest'
import { drawStroke, hexToHsl, hslToHex, isStrokes, keepColor, live, MY_COLORS_MAX, redoStroke, stagePoint, undoStroke, wiped, type Line, type Sketch } from './strokes'

const line = (seed: number): Line => ({ tool: 'crayon', c: '#f3f6fa', size: 1, seed, p: [[0.5, 0.5]] })

test('모두 지우기 hides every line before it, and undoing it brings them back', () => {
  let s: Sketch = { strokes: [], redo: [] }
  s = drawStroke(drawStroke(s, line(1)), line(2))
  s = drawStroke(s, { clear: true })
  expect(live(s.strokes)).toEqual([])
  expect(wiped(s.strokes)).toBe(true)
  s = drawStroke(s, line(3))
  expect(live(s.strokes).map((l) => l.seed)).toEqual([3])
  s = undoStroke(undoStroke(s))
  expect(live(s.strokes).map((l) => l.seed)).toEqual([1, 2])
  expect(wiped(s.strokes)).toBe(false)
})

test('undo and redo walk the lines one at a time, and a new line drops what was undone', () => {
  let s = drawStroke(drawStroke({ strokes: [], redo: [] }, line(1)), line(2))
  s = undoStroke(s)
  expect(live(s.strokes).map((l) => l.seed)).toEqual([1])
  expect(live(redoStroke(s).strokes).map((l) => l.seed)).toEqual([1, 2])
  s = drawStroke(s, line(3))
  expect(redoStroke(s)).toEqual(s)
  expect(undoStroke({ strokes: [], redo: [] })).toEqual({ strokes: [], redo: [] })
})

test('a pointer on the tilted box maps to the same spot on the upright drawing', () => {
  const box = { left: 100, top: 200, width: 250, height: 250 }
  const [px, py] = stagePoint(225, 356.25, box, 2.4)
  expect(px).toBeCloseTo(0.5)
  expect(py).toBeCloseTo(0.625)
  const flat = stagePoint(150, 300, box, 0)
  expect(flat[0]).toBeCloseTo(0.2)
  expect(flat[1]).toBeCloseTo(0.4)
  const [x, y] = stagePoint(300, 356.25, box, 90)
  expect(x).toBeCloseTo(0.5)
  expect(y).toBeCloseTo(0.325)
  expect(stagePoint(0, 0, box, 0)).toEqual([0, 0])
})

test('strokes read back from storage are used only in the stroke shape', () => {
  expect(isStrokes([line(1), { clear: true }])).toBe(true)
  expect(isStrokes([])).toBe(true)
  expect(isStrokes(undefined)).toBe(false)
  expect(isStrokes([{ ...line(1), tool: 'spray' }])).toBe(false)
  expect(isStrokes([{ ...line(1), c: 'url(x)' }])).toBe(false)
  expect(isStrokes([{ ...line(1), size: 7 }])).toBe(false)
  expect(isStrokes([{ ...line(1), p: [[0.1]] }])).toBe(false)
  expect(isStrokes([null])).toBe(false)
})

test('a mixed color is added once after the others, changes in place, and is not added when the palette is full', () => {
  expect(keepColor(['#111111'], '#222222', null)).toEqual(['#111111', '#222222'])
  expect(keepColor(['#111111', '#222222'], '#333333', 0)).toEqual(['#333333', '#222222'])
  expect(keepColor(['#111111', '#222222'], '#111111', null)).toEqual(['#111111', '#222222'])
  const full = Array.from({ length: MY_COLORS_MAX }, (_, i) => `#00000${i}`)
  expect(keepColor(full, '#ffffff', null)).toEqual(full)
  expect(8 + MY_COLORS_MAX).toBe(12)
})

test('a color survives the trip through the mixer sliders', () => {
  for (const hex of ['#d9383a', '#1f5a42', '#7fb3d9', '#f3f6fa', '#000000', '#808080']) {
    const back = hslToHex(hexToHsl(hex))
    const near = (a: string, b: string) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 3)
    expect(near(back, hex), `${hex} -> ${back}`).toBe(true)
  }
  expect(hslToHex([0, 100, 50])).toBe('#ff0000')
})
