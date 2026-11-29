import { expect, test } from 'vitest'
import { CREATE_FAILURE_MESSAGE, createFailure, inviteUrl, JOIN_FAILURE_MESSAGE, joinFailure, validateGroupName } from './group'

test('inviteUrl', () => expect(inviteUrl('https://a.vercel.app', 'ab12cd34')).toBe('https://a.vercel.app/g/ab12cd34'))

test.each([
  ['', 'empty'],
  ['   ', 'empty'],
  ['우리 동아리 크리스마스', null],
  ['가'.repeat(20), null],
  [` ${'가'.repeat(20)}  `, null],
  ['가'.repeat(21), 'too_long'],
  ['🎄'.repeat(20), null],
  ['🎄'.repeat(21), 'too_long'],
])('validateGroupName(%j) = %s', (raw, problem) => expect(validateGroupName(raw)).toBe(problem))

const raised = (message: string) => ({ code: 'P0001', message })

test.each([
  ['group_full', '정원이 다 찼어요'],
  ['deadline_passed', '참여가 마감됐어요'],
  ['invite_not_found', '초대 링크를 찾을 수 없어요'],
  ['not_authenticated', '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요'],
])('join raising %s shows %s', (code, message) => expect(JOIN_FAILURE_MESSAGE[joinFailure(raised(code))]).toBe(message))

test('join failing without a response shows the generic message', () =>
  expect(JOIN_FAILURE_MESSAGE[joinFailure(new TypeError('Failed to fetch'))]).toBe(JOIN_FAILURE_MESSAGE.failed))

test('create after the deadline', () => {
  expect(CREATE_FAILURE_MESSAGE[createFailure(raised('deadline_passed'))]).toBe('마감됐어요')
  expect(createFailure(raised('manito_box_required'))).toBe('failed')
})
