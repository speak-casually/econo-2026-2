import { expect, test, vi } from 'vitest'
import { adminFailureMessage, formatRate, metricLabel, parseGroupStatus, parseInquiries, parseThread, parseMetrics, parseReports } from './admin'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))

test('formatRate shows the percentage with its numerator and denominator', () => {
  expect(formatRate(2, 3)).toBe('66.7% (2/3)')
  expect(formatRate(0, 0)).toBe('- (0/0)')
  expect(formatRate(5, 5)).toBe('100.0% (5/5)')
})

test('a report row keeps its counts per reason, labelled as the report buttons label them', () => {
  const [row] = parseReports([
    {
      target_type: 'card',
      target_id: 'c1',
      report_count: 3,
      reason_counts: { privacy: 1, spam: 2 },
      first_reported_at: '2026-12-21T10:00:00+00:00',
      last_reported_at: '2026-12-21T11:41:00+00:00',
      preview: '무료 쿠폰',
      hidden: false,
    },
  ])
  expect(row).toEqual({
    target: 'card',
    id: 'c1',
    count: 3,
    reasons: [
      { label: '광고·홍보', count: 2 },
      { label: '개인정보 노출', count: 1 },
    ],
    lastAt: new Date('2026-12-21T11:41:00Z'),
    preview: '무료 쿠폰',
    hidden: false,
  })
})

test('a report on a target that is gone has no preview, and an unknown reason keeps its name', () => {
  const [row] = parseReports([
    { target_type: 'profile', target_id: 'p1', report_count: 1, reason_counts: { later: 1 }, last_reported_at: '2026-12-21T00:00:00Z', preview: null, hidden: true },
  ])
  expect(row.preview).toBeNull()
  expect(row.hidden).toBe(true)
  expect(row.reasons).toEqual([{ label: 'later', count: 1 }])
})

test('rows that are not what the function promises are refused', () => {
  expect(() => parseReports(null)).toThrow()
  expect(() => parseReports([{ target_type: 'song', target_id: 'x', report_count: 1, last_reported_at: '2026-12-21T00:00:00Z' }])).toThrow()
  expect(() => parseGroupStatus([{ group_id: 'g', name: '방', member_count: '3' }])).toThrow()
})

test('a group that has not been drawn has no draw time', () => {
  const base = { group_id: 'g', name: '방', member_count: 3, box_count: 4, manito_count: 1 }
  expect(parseGroupStatus([{ ...base, drawn_at: null }])[0].drawnAt).toBeNull()
  expect(parseGroupStatus([{ ...base, drawn_at: '2026-12-25T00:18:00+09:00' }])[0]).toEqual({
    id: 'g',
    name: '방',
    members: 3,
    boxes: 4,
    manitos: 1,
    drawnAt: new Date('2026-12-24T15:18:00Z'),
  })
})

test('group metrics are named by group kind, and an unknown metric keeps its name', () => {
  expect(metricLabel('card_rate')).toBe('카드 작성률')
  expect(metricLabel('gift_sent_rate_normal')).toBe('일반 그룹 · 선물 1회 이상 멤버')
  expect(metricLabel('groups_all_received_all_manito')).toBe('마니또 그룹 · 미수령자 0명 그룹')
  expect(parseMetrics([{ metric: 'new_metric', basis: 'B', numerator: 1, denominator: 2 }])).toEqual([
    { label: 'new_metric', numerator: 1, denominator: 2 },
  ])
})

test('a refused call says why', () => {
  expect(adminFailureMessage({ code: 'P0001', message: 'forbidden' })).toBe('관리자만 볼 수 있어요')
  expect(adminFailureMessage({ code: 'P0001', message: 'target_not_found' })).toBe('대상을 찾을 수 없어요')
  expect(adminFailureMessage(new Error('network'))).toBe('잠시 후 다시 시도해 주세요')
})

test('inquiries: a thread waits only when the server says so, and a message with no read time is unread', () => {
  const row = { user_id: 'u1', nickname: '하나', last_body: '안 돼요', last_at: '2027-01-02T00:00:00Z' }
  expect(parseInquiries([{ ...row, waiting: true }, { ...row, waiting: null }]).map((t) => t.waiting)).toEqual([true, false])
  expect(parseThread([{ id: 3, sender: 'user', body: '안 돼요', created_at: '2027-01-02T00:00:00Z', read_at: null }])).toEqual([
    { id: 3, sender: 'user', body: '안 돼요', createdAt: new Date('2027-01-02T00:00:00Z'), readAt: null },
  ])
  expect(() => parseInquiries([{ ...row, nickname: null }])).toThrow()
})
