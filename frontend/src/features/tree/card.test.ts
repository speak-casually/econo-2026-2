import { expect, test } from 'vitest'
import { cardTemplate, CARD_TEMPLATES, saveFailure, validateLetter } from './card'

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
  expect(cardTemplate('cookie').emoji).toBe('🍪')
  expect(cardTemplate('retired')).toBe(CARD_TEMPLATES[0])
})

test.each([
  [{ code: '23505', message: 'duplicate key' }, 'duplicate'],
  [{ code: 'P0001', message: 'banned_word' }, 'banned'],
  [{ code: '42501', message: 'new row violates row-level security policy' }, 'closed'],
  [{ code: '23514', message: 'check constraint' }, 'invalid'],
  [{ code: '08006', message: 'connection failure' }, 'failed'],
  [new TypeError('Failed to fetch'), 'failed'],
  [null, 'failed'],
])('saveFailure(%o) = %s', (e, reason) => expect(saveFailure(e)).toBe(reason))
