import { expect, test } from 'vitest'
import { profileSaveFailure, validateNickname } from './profile'

test.each([
  ['', 'empty'],
  ['   ', 'empty'],
  ['눈사람조아', null],
  ['가'.repeat(12), null],
  [`  ${'가'.repeat(12)} `, null],
  ['가'.repeat(13), 'too_long'],
  ['🎄'.repeat(12), null],
  ['🎄'.repeat(13), 'too_long'],
])('validateNickname(%j) = %s', (raw, problem) => expect(validateNickname(raw)).toBe(problem))

test('a nickname change the deadline trigger refused is told apart from other failures', () => {
  expect(profileSaveFailure({ code: 'P0001', message: 'deadline_passed' })).toBe('deadline_passed')
  expect(profileSaveFailure({ code: 'XX000', message: 'deadline_passed' })).toBe('failed')
  expect(profileSaveFailure(new Error('boom'))).toBe('failed')
})
