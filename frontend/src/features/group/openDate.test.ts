import { expect, test, vi } from 'vitest'
import { formatKstDay, fromKstInputs, kstInputs } from '../../lib/kst'
import { openDateAllowed } from './OpenDateSheet'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))

test('an open date is 10 minutes to a year away', () => {
  const now = new Date('2027-01-01T00:00:00Z')
  const after = (ms: number) => openDateAllowed(new Date(now.getTime() + ms), now)
  const TEN_MINUTES = 10 * 60 * 1000
  const YEAR = 365 * 24 * 60 * 60 * 1000
  expect([-1, TEN_MINUTES - 1, TEN_MINUTES, YEAR, YEAR + 1].map(after)).toEqual([false, false, true, true, false])
})

test('the date and time fields are read as Korean time wherever the phone is', () => {
  const d = new Date('2027-01-09T15:30:00Z')
  expect(kstInputs(d)).toEqual({ date: '2027-01-10', time: '00:30' })
  expect(fromKstInputs('2027-01-10', '00:30')).toEqual(d)
  expect(fromKstInputs('', '00:30')).toBeNull()
  expect(fromKstInputs('2027-01-10', '')).toBeNull()
  expect(formatKstDay(d)).toBe('2027. 1. 10.')
})
