import { expect, test } from 'vitest'
import {
  addStep,
  baseArt,
  carriedDraft,
  firstDraft,
  DRAWING_MAX_BYTES,
  exportSize,
  liveStrokes,
  NO_HISTORY,
  parseSteps,
  pictureChange,
  redo,
  undo,
  type CardDraft,
  type Stroke,
} from './drawing'

const stroke = (seed: number): Stroke => ({ tool: 'crayon', color: '#f3f6fa', size: 1, seed, points: [[0.1, 0.2], [0.3, 0.4]] })

test('undo past the first stroke stops at an empty card', () => {
  let h = addStep(addStep(NO_HISTORY, stroke(1)), stroke(2))
  for (let i = 0; i < 5; i++) h = undo(h)
  expect(h.done).toEqual([])
  expect(liveStrokes(h.done)).toEqual([])
})

test('redo brings back undone strokes in order, until a new stroke is drawn', () => {
  const drawn = addStep(addStep(NO_HISTORY, stroke(1)), stroke(2))
  expect(redo(redo(redo(undo(undo(drawn))))).done).toEqual(drawn.done)
  expect(redo(addStep(undo(drawn), stroke(3))).done).toEqual([stroke(1), stroke(3)])
})

test('모두 지우기 wipes the card and 되돌리기 brings the strokes back', () => {
  const cleared = addStep(addStep(NO_HISTORY, stroke(1)), { clear: true })
  expect(liveStrokes(cleared.done)).toEqual([])
  expect(liveStrokes(addStep(cleared, stroke(2)).done)).toEqual([stroke(2)])
  expect(liveStrokes(undo(cleared).done)).toEqual([stroke(1)])
})

test.each([
  ['template', [], 'none'],
  ['template', [stroke(1)], 'new'],
  ['template', [stroke(1), { clear: true }], 'none'],
  ['night', [], 'new'],
  ['saved', [], 'keep'],
  ['saved', [stroke(1), { clear: true }], 'keep'],
  ['saved', [stroke(1)], 'new'],
] as const)('saving with base %s and steps %j: picture %s', (base, steps, change) =>
  expect(pictureChange(base, steps)).toBe(change),
)

test('the stored picture is 3:4 and fits the bucket limit even uncompressed', () => {
  const { width, height } = exportSize()
  expect(width / height).toBe(3 / 4)
  expect(width * height * 4).toBeLessThan(DRAWING_MAX_BYTES)
  expect(exportSize(240)).toEqual({ width: 240, height: 320 })
})

test('steps carried as JSON come back; anything else is dropped', () => {
  const steps = [stroke(1), { clear: true as const }, stroke(2)]
  expect(parseSteps(JSON.parse(JSON.stringify(steps)))).toEqual(steps)
  expect(
    parseSteps([
      { ...stroke(1), tool: 'spray' },
      { ...stroke(1), color: 'url(x)' },
      { ...stroke(1), size: 9 },
      { ...stroke(1), points: [[2, 0]] },
      { ...stroke(1), points: [] },
      null,
    ]),
  ).toEqual([])
  expect(parseSteps('strokes')).toEqual([])
})

const stored = { template: 'cookie', letter: '편지', stickers: [{ id: 'star' as const, x: 0.5, y: 0.1 }], drawingPath: null }
const drawn: CardDraft = { template: 'tree', letter: '쓰던 편지', stickers: [{ id: 'bell', x: 0.2, y: 0.8 }], base: 'kraft', steps: [stroke(1)] }

test('a draft carried through the Kakao trip comes back whole', () => {
  expect(carriedDraft(JSON.parse(JSON.stringify({ draft: drawn })))).toEqual(drawn)
  expect(firstDraft(stored, carriedDraft({ draft: drawn }))).toEqual(drawn)
})

test('a draft from before stickers and drawing still resumes with its letter', () => {
  expect(carriedDraft({ draft: { template: 'tree', letter: '편지' } })).toEqual({ template: 'tree', letter: '편지', stickers: [], base: 'template', steps: [] })
})

test.each([null, undefined, 'draft', {}, { draft: null }, { draft: { template: 'tree' } }, { draft: { template: 1, letter: '편지' } }])(
  'router state %j carries no draft',
  (state) => expect(carriedDraft(state)).toBeNull(),
)

test('the editor opens with the stored card, drawing on its saved picture when it has one', () => {
  expect(firstDraft(null, null)).toEqual({ template: 'snowflake', letter: '', stickers: [], base: 'template', steps: [] })
  expect(firstDraft(stored, null)).toEqual({ template: 'cookie', letter: '편지', stickers: stored.stickers, base: 'template', steps: [] })
  expect(firstDraft({ ...stored, drawingPath: 'u1/a.png' }, null).base).toBe('saved')
})

test('a carried draft built on a saved picture falls back to the template on a card without one', () => {
  const onSaved = { ...drawn, base: 'saved' as const }
  expect(firstDraft(stored, onSaved).base).toBe('template')
  expect(firstDraft({ ...stored, drawingPath: 'u1/a.png' }, onSaved).base).toBe('saved')
})

test.each(['night', 'snow', 'kraft'] as const)('the %s paper is grainy on screen and flat in the stored picture', (base) => {
  expect(baseArt(base, 'tree')).toContain('feTurbulence')
  const stored = baseArt(base, 'tree', false)
  expect(stored).not.toContain('feTurbulence')
  expect(stored).toMatch(/<rect width="120" height="160" fill="#[0-9a-f]{6}"\/>/)
})

test('the night paper keeps its stars without the grain', () => {
  expect(baseArt('night', 'tree', false).match(/<circle/g)).toHaveLength(16)
})
