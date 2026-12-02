import { expect, test } from 'vitest'
import { errorCode, isBannedWord, isPermissionDenied, isUniqueViolation } from './errors'

test('unique violation', () => {
  expect(isUniqueViolation({ code: '23505' })).toBe(true)
  expect(isUniqueViolation({ code: '42501' })).toBe(false)
})

test('permission denied', () => {
  expect(isPermissionDenied({ code: '42501' })).toBe(true)
  expect(isPermissionDenied({ code: '23505' })).toBe(false)
})

test('banned word', () => {
  expect(isBannedWord({ code: 'P0001', message: 'banned_word' })).toBe(true)
  expect(isBannedWord({ code: 'P0001', message: 'something else' })).toBe(false)
  expect(isBannedWord({ code: '42501', message: 'banned_word' })).toBe(false)
  expect(isBannedWord({ message: 'banned_word' })).toBe(false)
})

test.each([null, undefined, 'banned_word', new Error('boom'), { code: 23505 }])('%o is no known error', (e) => {
  expect(errorCode(e)).toBe(null)
  expect(isUniqueViolation(e)).toBe(false)
  expect(isPermissionDenied(e)).toBe(false)
  expect(isBannedWord(e)).toBe(false)
})

test('errorCode reads the Postgres code', () => expect(errorCode({ code: '23514', message: 'x' })).toBe('23514'))
