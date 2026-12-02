import { expect, test } from 'vitest'
import { dDayKst, msUntilNextKstDay } from './time'

test.each([
  ['2026-12-20T15:00:00Z', 4],
  ['2026-12-24T14:59:59Z', 1],
  ['2026-12-24T15:00:00Z', 0],
  ['2026-12-25T15:00:00Z', -1],
])('dDayKst(%s) = %i', (iso, d) => expect(dDayKst(new Date(iso))).toBe(d))

test('dDayKst는 기준 시각의 KST 날짜로 센다', () => {
  expect(dDayKst(new Date('2026-12-24T15:00:00Z'), new Date('2026-12-25T12:25:00+09:00'))).toBe(0)
  expect(dDayKst(new Date('2026-12-20T15:00:00Z'), new Date('2026-12-21T00:00:00+09:00'))).toBe(0)
})

test.each([
  ['2026-12-20T14:59:59Z', 1000],
  ['2026-12-20T15:00:00Z', 24 * 60 * 60 * 1000],
  ['2026-12-20T03:00:00Z', 12 * 60 * 60 * 1000],
])('msUntilNextKstDay(%s) = %i', (iso, ms) => expect(msUntilNextKstDay(new Date(iso))).toBe(ms))
