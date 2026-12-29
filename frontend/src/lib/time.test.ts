import { expect, test } from 'vitest'
import { dDayKst, dDayLabel, formatKst, isBeforeOpen, msUntilNextKstDay, phaseAt } from './time'

const christmas = new Date('2026-12-25T12:25:00+09:00')

test.each([
  ['2026-12-20T15:00:00Z', 4],
  ['2026-12-24T14:59:59Z', 1],
  ['2026-12-24T15:00:00Z', 0],
  ['2026-12-25T15:00:00Z', -1],
])('dDayKst(%s) = %i', (iso, d) => expect(dDayKst(new Date(iso), christmas)).toBe(d))

test.each([
  ['2026-12-20T15:00:00Z', 'D-4'],
  ['2026-12-24T15:00:00Z', 'D-DAY'],
  ['2026-12-25T15:00:00Z', null],
])('dDayLabel(%s) = %s', (iso, label) => expect(dDayLabel(new Date(iso), christmas)).toBe(label))

test('a round takes gifts until the very moment it opens, and none without a date', () => {
  expect(phaseAt(null, christmas)).toBe('none')
  expect(phaseAt(christmas, new Date(christmas.getTime() - 1))).toBe('gifting')
  expect(phaseAt(christmas, christmas)).toBe('opened')
})

test('formatKst', () => expect(formatKst(new Date('2026-12-25T03:25:00Z'))).toBe('12/25 12:25'))

test('dDayKst는 기준 시각의 KST 날짜로 센다', () => {
  expect(dDayKst(new Date('2026-12-24T15:00:00Z'), new Date('2026-12-25T12:25:00+09:00'))).toBe(0)
  expect(dDayKst(new Date('2026-12-20T15:00:00Z'), new Date('2026-12-21T00:00:00+09:00'))).toBe(0)
  expect(dDayLabel(new Date('2026-12-20T15:00:00Z'), new Date('2026-12-22T12:25:00+09:00'))).toBe('D-1')
})

test.each([
  ['2026-12-20T14:59:59Z', 1000],
  ['2026-12-20T15:00:00Z', 24 * 60 * 60 * 1000],
  ['2026-12-20T03:00:00Z', 12 * 60 * 60 * 1000],
])('msUntilNextKstDay(%s) = %i', (iso, ms) => expect(msUntilNextKstDay(new Date(iso))).toBe(ms))

test('writes are closed to everyone but admins until the service opens', () => {
  const openAt = new Date('2026-12-21T00:00:00+09:00')
  const before = new Date(openAt.getTime() - 1)
  expect(isBeforeOpen(openAt, before, false)).toBe(true)
  expect(isBeforeOpen(openAt, before, true)).toBe(false)
  expect(isBeforeOpen(openAt, openAt, false)).toBe(false)
})
