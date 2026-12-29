import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { formatKstDay, fromKstInputs, kstInputs } from '../../lib/kst'
import { OPEN_DATE_FAILURE, openDateError } from './openDate'
import { OpenDateSheet } from './OpenDateSheet'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const YEAR = 365 * DAY

test('an initial or next-round open date is 10 minutes to a year away', () => {
  const now = new Date('2027-01-01T00:00:00Z')
  const check = (ms: number, currentOpenAt: Date | null = null) =>
    openDateError(new Date(now.getTime() + ms), now, currentOpenAt)

  expect(check(-1)).toBe('past')
  expect(check(10 * MINUTE - 1)).toBe('too_soon')
  expect(check(10 * MINUTE)).toBeNull()
  expect(check(YEAR)).toBeNull()
  expect(check(YEAR + 1)).toBe('too_far')
  expect(check(10 * MINUTE, null)).toBeNull()
})

test('pulling an existing open date earlier requires at least 24 hours left', () => {
  const now = new Date('2027-01-05T12:00:00+09:00')
  const current = new Date('2027-01-10T20:00:00+09:00')

  expect(openDateError(new Date(now.getTime() + 24 * HOUR), now, current)).toBeNull()
  expect(openDateError(new Date(now.getTime() + 24 * HOUR - SECOND), now, current)).toBe('open_date_too_soon')
  expect(openDateError(new Date('2027-01-05T20:00:00+09:00'), now, current)).toBe('open_date_too_soon')
  expect(openDateError(new Date(now.getTime() - 1), now, current)).toBe('past')
  expect(openDateError(new Date(now.getTime() + YEAR + 1), now, current)).toBe('too_far')
})

test('under 24 hours left, pushing later within 24 hours is allowed while pulling earlier is blocked', () => {
  const now = new Date('2027-01-05T00:00:00Z')
  const current = new Date(now.getTime() + 12 * HOUR)

  expect(openDateError(new Date(now.getTime() + 18 * HOUR), now, current)).toBeNull()
  expect(openDateError(new Date(now.getTime() + 6 * HOUR), now, current)).toBe('open_date_too_soon')
})

test('OpenDateSheet shows the warning alert and disables submit when the picked date is invalid', () => {
  expect(OPEN_DATE_FAILURE.past).toBe('이미 지난 시각은 고를 수 없어요')
  expect(OPEN_DATE_FAILURE.too_far).toBe('지금부터 1년 안으로 골라 주세요')
  expect(OPEN_DATE_FAILURE.too_soon).toBe('지금부터 10분 이후로 골라 주세요')
  expect(OPEN_DATE_FAILURE.open_date_too_soon).toBe('앞당길 때는 친구들이 준비할 수 있게 24시간 넘게 남겨 주세요')

  const now = new Date('2027-01-05T12:00:00+09:00')
  vi.useFakeTimers()
  vi.setSystemTime(now)
  try {
    const renderSheet = (openAt: Date | null) =>
      renderToStaticMarkup(
        createElement(OpenDateSheet, {
          groupId: 'g1',
          moving: openAt ? { id: 'r1', openAt, undelivered: null } : null,
          hasGifts: false,
          onSet: () => {},
          onClose: () => {},
        }),
      )

    const initialHtml = renderSheet(null)
    expect(initialHtml).toContain('정하고 나면 24시간 안으로는 앞당길 수 없어요')

    const validHtml = renderSheet(new Date(now.getTime() + 3 * DAY))
    expect(validHtml).not.toContain('정하고 나면 24시간 안으로는 앞당길 수 없어요')
    expect(validHtml).not.toContain('role="alert"')
    expect(validHtml).toContain('min="2027-01-05"')
    expect(validHtml).toMatch(/<button[^>]*class="btn primary block tnum"[^>]*>1월 8일 12:00에 열기<\/button>/)
    expect(validHtml).not.toMatch(/<button[^>]*class="btn primary block tnum"[^>]*disabled/)

    const pastHtml = renderSheet(new Date(now.getTime() - MINUTE))
    expect(pastHtml).toContain('role="alert"')
    expect(pastHtml).toContain(OPEN_DATE_FAILURE.past)
    expect(pastHtml).toMatch(/<button[^>]*class="btn primary block tnum"[^>]*disabled/)

    const tooFarHtml = renderSheet(new Date(now.getTime() + YEAR + DAY))
    expect(tooFarHtml).toContain('role="alert"')
    expect(tooFarHtml).toContain(OPEN_DATE_FAILURE.too_far)
    expect(tooFarHtml).toMatch(/<button[^>]*class="btn primary block tnum"[^>]*disabled/)

    const under10MinHtml = renderSheet(new Date(now.getTime() + 5 * MINUTE))
    expect(under10MinHtml).toContain('role="alert"')
    expect(under10MinHtml).toContain(OPEN_DATE_FAILURE.too_soon)
    expect(under10MinHtml).toMatch(/<button[^>]*class="btn primary block tnum"[^>]*disabled/)

    const subMinuteUnder24h = new Date(now.getTime() + 12 * HOUR + 30 * SECOND)
    const tooSoonHtml = renderSheet(subMinuteUnder24h)
    expect(tooSoonHtml).toContain('role="alert"')
    expect(tooSoonHtml).toContain(OPEN_DATE_FAILURE.open_date_too_soon)
    expect(tooSoonHtml).toMatch(/<button[^>]*class="btn primary block tnum"[^>]*disabled/)
  } finally {
    vi.useRealTimers()
  }
})

test('the date and time fields are read as Korean time wherever the phone is', () => {
  const d = new Date('2027-01-09T15:30:00Z')
  expect(kstInputs(d)).toEqual({ date: '2027-01-10', time: '00:30' })
  expect(fromKstInputs('2027-01-10', '00:30')).toEqual(d)
  expect(fromKstInputs('', '00:30')).toBeNull()
  expect(fromKstInputs('2027-01-10', '')).toBeNull()
  expect(formatKstDay(d)).toBe('2027. 1. 10.')
})
