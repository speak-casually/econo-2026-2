import { expect, test } from 'vitest'
import { dDayKst, dDayLabel, formatKst, phaseAt } from './time'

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

test('formatKst shows KST month/day hour:minute', () => expect(formatKst(new Date('2026-12-25T03:25:00Z'))).toBe('12/25 12:25'))
