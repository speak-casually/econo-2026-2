import { expect, test } from 'vitest'
import { dDayKst, formatKst } from './time'

test.each([
  ['2026-12-20T15:00:00Z', 4],
  ['2026-12-24T14:59:59Z', 1],
  ['2026-12-24T15:00:00Z', 0],
  ['2026-12-25T15:00:00Z', -1],
])('dDayKst(%s) = %i', (iso, d) => expect(dDayKst(new Date(iso))).toBe(d))

test('formatKst', () => expect(formatKst(new Date('2026-12-25T03:25:00Z'))).toBe('12/25 12:25'))
