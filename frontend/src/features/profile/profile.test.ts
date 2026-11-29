import { expect, test } from 'vitest'
import { validateNickname } from './profile'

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
