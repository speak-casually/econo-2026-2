import { expect, test } from 'vitest'
import {
  swipeStep,
  CardGoneError,
  cardTemplate,
  CARD_TEMPLATES,
  deckFrom,
  draftFrom,
  isDeck,
  keysetAfter,
  mergeBatch,
  saveFailure,
  shouldLeaveCardOnEscape,
  stepDeck,
  validateLetter,
} from './card'

test.each([
  ['', 'empty'],
  ['  \n ', 'empty'],
  ['메리', null],
  ['가'.repeat(300), null],
  [`  ${'가'.repeat(300)}\n`, null],
  ['가'.repeat(301), 'too_long'],
  ['🎄'.repeat(300), null],
  ['🎄'.repeat(301), 'too_long'],
])('validateLetter(%j) = %s', (raw, problem) => expect(validateLetter(raw)).toBe(problem))

test('six templates with unique ids', () => {
  expect(CARD_TEMPLATES).toHaveLength(6)
  expect(new Set(CARD_TEMPLATES.map((t) => t.id)).size).toBe(6)
})

test('a stored template resolves to itself and an unknown one to the first', () => {
  expect(cardTemplate('cookie').id).toBe('cookie')
  expect(cardTemplate('retired')).toBe(CARD_TEMPLATES[0])
})

test('editing a card keeps its stored template id, even one this build does not know', () => {
  expect(draftFrom({ template: 'retired', letter: '편지' })).toEqual({ template: 'retired', letter: '편지' })
  expect(draftFrom({ template: 'cookie', letter: '편지' })).toEqual({ template: 'cookie', letter: '편지' })
  expect(draftFrom(null)).toEqual({ template: 'snowflake', letter: '' })
})

test.each([
  [{ code: '23505', message: 'duplicate key' }, 'duplicate'],
  [{ code: 'P0001', message: 'banned_word' }, 'banned'],
  [{ code: '42501', message: 'new row violates row-level security policy' }, 'closed'],
  [{ __isStorageError: true, status: 400, statusCode: '403', message: 'new row violates row-level security policy' }, 'closed'],
  [{ __isStorageError: true, status: 400, statusCode: '413', message: 'too large' }, 'failed'],
  [{ code: '23514', message: 'check constraint' }, 'invalid'],
  [new CardGoneError(), 'gone'],
  [{ code: '08006', message: 'connection failure' }, 'failed'],
  [new TypeError('Failed to fetch'), 'failed'],
  [null, 'failed'],
])('saveFailure(%o) = %s', (e, reason) => expect(saveFailure(e)).toBe(reason))

test('the deck starts at the current card and drops its duplicate', () => {
  expect(deckFrom(['b', 'a', 'c'], 'a')).toEqual({ ids: ['a', 'b', 'c'], index: 0 })
  expect(deckFrom([], 'a')).toEqual({ ids: ['a'], index: 0 })
})

test('stepping forward then back returns to the same card, wrapping at both ends', () => {
  const deck = deckFrom(['b', 'c'], 'a')
  const ids = (d: { ids: string[]; index: number }) => d.ids[d.index]
  expect(ids(stepDeck(deck, 1))).toBe('b')
  expect(ids(stepDeck(stepDeck(deck, 1), -1))).toBe('a')
  expect(ids(stepDeck(deck, -1))).toBe('c')
  expect(ids(stepDeck(stepDeck(stepDeck(deck, 1), 1), 1))).toBe('a')
})

test.each([
  [{ ids: ['a', 'b'], index: 1 }, true],
  [{ ids: ['a'], index: 1 }, false],
  [{ ids: [1], index: 0 }, false],
  [{ ids: ['a'], index: 0.5 }, false],
  [null, false],
  ['deck', false],
])('isDeck(%j) = %s', (value, ok) => expect(isDeck(value)).toBe(ok))

test('keysetAfter', () => {
  expect(keysetAfter('like_count', 3, 'abc')).toBe('like_count.lt."3",and(like_count.eq."3",id.gt.abc)')
  expect(keysetAfter('created_at', '2026-12-01T00:00:00.123456+00:00', 'abc')).toBe(
    'created_at.lt."2026-12-01T00:00:00.123456+00:00",and(created_at.eq."2026-12-01T00:00:00.123456+00:00",id.gt.abc)',
  )
})

test('mergeBatch keeps cards where they are, updates them, and puts new ones in the places of those gone', () => {
  const card = (id: string, likeCount = 0) => ({ id, likeCount })
  expect(mergeBatch([], [card('b'), card('a')]).map((c) => c.id)).toEqual(['b', 'a'])
  expect(mergeBatch([card('a'), card('b'), card('c')], [card('d'), card('c', 5), card('a'), card('e')])).toEqual([card('a'), card('d'), card('c', 5), card('e')])
  expect(mergeBatch([card('a'), card('b')], [card('b')])).toEqual([card('b')])
})

test('Escape leaves card view only when unmodified and nothing else owns the key', () => {
  const esc = { key: 'Escape', defaultPrevented: false }
  expect(shouldLeaveCardOnEscape(esc, { dialogOpen: false, editableTarget: false })).toBe(true)
  expect(shouldLeaveCardOnEscape({ key: 'Enter', defaultPrevented: false }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape({ key: 'Escape', defaultPrevented: true }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape({ ...esc, isComposing: true }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape({ ...esc, metaKey: true }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape({ ...esc, ctrlKey: true }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape({ ...esc, altKey: true }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape({ ...esc, shiftKey: true }, { dialogOpen: false, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape(esc, { dialogOpen: true, editableTarget: false })).toBe(false)
  expect(shouldLeaveCardOnEscape(esc, { dialogOpen: false, editableTarget: true })).toBe(false)
})

test('a sideways swipe turns the deck, a short or upward one does not', () => {
  expect(swipeStep(-80, 10)).toBe(1)
  expect(swipeStep(80, -10)).toBe(-1)
  expect(swipeStep(-30, 0)).toBeNull()
  expect(swipeStep(-80, 70)).toBeNull()
})
