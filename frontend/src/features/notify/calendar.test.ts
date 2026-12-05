import { expect, test } from 'vitest'
import { buildIcs, googleCalendarUrl } from './calendar'

const openAt = new Date('2026-12-25T12:25:00+09:00')
const now = new Date('2026-12-01T09:30:15Z')
const site = 'https://christmas-gift-for-you.example.com'

const unfold = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n')

test('the event starts at 12/25 12:25 KST, lasts 30 minutes, and is named for the open', () => {
  const lines = unfold(buildIcs(site, openAt, now))
  expect(lines).toContain('DTSTART:20261225T032500Z')
  expect(lines).toContain('DTEND:20261225T035500Z')
  expect(lines).toContain('SUMMARY:Christmas Gift For You 선물 개봉')
})

test('every line ends in CRLF and none is longer than 75 octets', () => {
  const ics = buildIcs(`${site}/${'a'.repeat(120)}`, openAt, now)
  expect(ics.endsWith('\r\n')).toBe(true)
  expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
})

test('the description escapes its comma and newline and carries the site address', () => {
  const lines = unfold(buildIcs(site, openAt, now))
  expect(lines).toContain(`DESCRIPTION:12/25 12:25\\, 함께 여는 크리스마스 선물\\n${site}`)
  expect(lines).toContain(`URL:${site}`)
})

test('a later download keeps the UID and stamps the new time', () => {
  const uid = (ics: string) => unfold(ics).find((l) => l.startsWith('UID:'))
  const later = buildIcs(site, openAt, new Date('2026-12-20T00:00:00Z'))
  expect(uid(later)).toBe(uid(buildIcs(site, openAt, now)))
  expect(unfold(later)).toContain('DTSTAMP:20261220T000000Z')
})

test('the description shows the open time it was built for', () => {
  const lines = unfold(buildIcs(site, new Date('2026-12-25T13:00:00+09:00'), now))
  expect(lines).toContain(`DESCRIPTION:12/25 13:00\\, 함께 여는 크리스마스 선물\\n${site}`)
})

test('the calendar rings ten minutes before and again at the open', () => {
  const lines = unfold(buildIcs(site, openAt, now))
  expect(lines.filter((l) => l.startsWith('TRIGGER:'))).toEqual(['TRIGGER:-PT10M', 'TRIGGER:PT0S'])
  expect(lines.filter((l) => l === 'BEGIN:VALARM')).toHaveLength(2)
})

test('the Google Calendar link carries the same 30 minutes in UTC and the site address', () => {
  const url = new URL(googleCalendarUrl(site, openAt))
  expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
  expect(url.searchParams.get('action')).toBe('TEMPLATE')
  expect(url.searchParams.get('dates')).toBe('20261225T032500Z/20261225T035500Z')
  expect(url.searchParams.get('text')).toBe('Christmas Gift For You 선물 개봉')
  expect(url.searchParams.get('details')).toContain(site)
})
