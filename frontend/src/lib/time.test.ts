import { expect, test } from 'vitest'
import { dDayKst, dDayLabel, formatKst, isBeforeOpen, msUntilNextKstDay, nextPhaseChange, phaseAt, reactionsClosed } from './time'

test.each([
  ['2026-12-20T15:00:00Z', 4],
  ['2026-12-24T14:59:59Z', 1],
  ['2026-12-24T15:00:00Z', 0],
  ['2026-12-25T15:00:00Z', -1],
])('dDayKst(%s) = %i', (iso, d) => expect(dDayKst(new Date(iso))).toBe(d))

test.each([
  ['2026-12-20T15:00:00Z', 'D-4'],
  ['2026-12-24T15:00:00Z', 'D-DAY'],
  ['2026-12-25T15:00:00Z', null],
])('dDayLabel(%s) = %s', (iso, label) => expect(dDayLabel(new Date(iso))).toBe(label))

const config = {
  deadlineAt: new Date('2026-12-24T14:59:00Z'),
  openAt: new Date('2026-12-25T03:25:00Z'),
  treeDeadlineAt: new Date('2026-12-25T14:59:00Z'),
}

test.each([
  ['2026-12-24T14:58:59Z', 'gifting'],
  ['2026-12-24T14:59:00Z', 'waiting'],
  ['2026-12-25T03:24:59Z', 'waiting'],
  ['2026-12-25T03:25:00Z', 'opened'],
])('phaseAt(%s) = %s', (iso, phase) => expect(phaseAt(config, new Date(iso))).toBe(phase))

test.each([
  ['2026-12-20T00:00:00Z', config.deadlineAt],
  ['2026-12-24T14:59:00Z', config.openAt],
  ['2026-12-25T03:25:00Z', null],
])('nextPhaseChange(%s)', (iso, next) => expect(nextPhaseChange(config, new Date(iso))).toEqual(next))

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

test('좋아요는 반응 마감 시각부터 닫힌다', () => {
  const deadline = new Date('2026-12-31T23:59:00+09:00')
  expect(reactionsClosed(new Date('2026-12-31T23:58:59+09:00'), deadline)).toBe(false)
  expect(reactionsClosed(deadline, deadline)).toBe(true)
})

test('writes are closed to everyone but admins until the service opens', () => {
  const openAt = new Date('2026-12-21T00:00:00+09:00')
  const before = new Date(openAt.getTime() - 1)
  expect(isBeforeOpen(openAt, before, false)).toBe(true)
  expect(isBeforeOpen(openAt, before, true)).toBe(false)
  expect(isBeforeOpen(openAt, openAt, false)).toBe(false)
})
