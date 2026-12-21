import { expect, test } from 'vitest'
import { hasUnreadReply, inquiryBody, inquiryFailureMessage, mergeMessages, type InquiryMessage } from './inquiry'

const at = new Date('2026-12-22T10:00:00+09:00')
const msg = (id: number, sender: InquiryMessage['sender'] = 'user', readAt: Date | null = null): InquiryMessage => ({
  id,
  sender,
  body: `m${id}`,
  createdAt: at,
  readAt,
})

test('a body is sent trimmed, from 1 to 1000 characters counted as Postgres does', () => {
  expect(inquiryBody('  로그인이 안 돼요\n')).toBe('로그인이 안 돼요')
  expect(inquiryBody('첫 줄\n둘째 줄')).toBe('첫 줄\n둘째 줄')
  expect(inquiryBody('🎄'.repeat(1000))).toBe('🎄'.repeat(1000))
  expect(inquiryBody('가'.repeat(1001))).toBeNull()
})

test('an empty or blank body is not sent', () => {
  for (const raw of ['', '   ', '\n\t', '　']) expect(inquiryBody(raw)).toBeNull()
})

test('merging keeps the thread in id order with each message once', () => {
  const merged = mergeMessages([msg(1), msg(3)], [msg(4, 'admin'), msg(2, 'admin'), msg(3)])
  expect(merged.map((m) => m.id)).toEqual([1, 2, 3, 4])
})

test('a message that comes again replaces the copy on screen', () => {
  const read = new Date('2026-12-22T10:05:00+09:00')
  const merged = mergeMessages([msg(1, 'admin')], [msg(1, 'admin', read)])
  expect(merged).toEqual([msg(1, 'admin', read)])
})

test('only an operator message nobody marked read counts as an unread reply', () => {
  expect(hasUnreadReply([msg(1, 'user'), msg(2, 'admin', at)])).toBe(false)
  expect(hasUnreadReply([msg(1, 'user'), msg(2, 'admin')])).toBe(true)
  expect(hasUnreadReply([])).toBe(false)
})

test('send_inquiry refusals read as their own message, anything else as a failed send', () => {
  expect(inquiryFailureMessage({ code: 'P0001', message: 'invalid_body' })).toBe('메시지를 1~1000자로 적어 주세요')
  expect(inquiryFailureMessage({ code: 'P0001', message: 'rate_limited' })).toBe('잠시 후 다시 시도해 주세요')
  expect(inquiryFailureMessage({ code: 'P0001', message: 'profile_required' })).toBe('프로필을 먼저 만들어 주세요')
  for (const e of [{ code: 'P0001', message: 'constructor' }, { code: '42501', message: 'invalid_body' }, new Error('offline'), null])
    expect(inquiryFailureMessage(e)).toBe('보내지 못했어요. 잠시 후 다시 시도해 주세요')
})
