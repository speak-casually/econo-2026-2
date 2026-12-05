// The 12/25 open as an iCalendar file (RFC 5545), for people with no notify channel to add to their calendar.

import { formatKst } from '../../lib/kst.ts'

const SUMMARY = 'Christmas Gift For You 선물 개봉'
const DURATION_MS = 30 * 60 * 1000

export const ICS_FILE_NAME = 'christmas-gift-for-you.ics'

// The open time FE-16 fixes for the event. The build ships a static /christmas-gift-for-you.ics for it (vite.config.ts),
// because in-app browsers such as KakaoTalk's and iOS ignore data: downloads. When app_config moves open_at away from
// this, the button falls back to a data: file with the new time.
export const ICS_OPEN_AT = new Date('2026-12-25T12:25:00+09:00')

// One UID for every download, so importing the file again updates the event instead of adding a second one.
const UID = 'gift-open-2026@christmas-gift-for-you'

const icsTime = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')

const escapeText = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')

const encoder = new TextEncoder()

// A line longer than 75 octets continues on the next line after CRLF and one space.
function fold(line: string): string {
  let out = ''
  let size = 0
  for (const ch of line) {
    const n = encoder.encode(ch).length
    if (size + n > 75) {
      out += '\r\n '
      size = 1
    }
    out += ch
    size += n
  }
  return out
}

// Google Calendar's add-event link, for Android phones whose calendar app does not open a downloaded .ics.
// Google drops our alarms here and uses the person's default reminder.
export function googleCalendarUrl(siteUrl: string, openAt: Date): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: SUMMARY,
    dates: `${icsTime(openAt)}/${icsTime(new Date(openAt.getTime() + DURATION_MS))}`,
    details: `${formatKst(openAt)}, 함께 여는 크리스마스 선물\n${siteUrl}`,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

export function buildIcs(siteUrl: string, openAt: Date, now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Christmas Gift For You//KO',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${UID}`,
    `DTSTAMP:${icsTime(now)}`,
    `DTSTART:${icsTime(openAt)}`,
    `DTEND:${icsTime(new Date(openAt.getTime() + DURATION_MS))}`,
    `SUMMARY:${escapeText(SUMMARY)}`,
    `DESCRIPTION:${escapeText(`${formatKst(openAt)}, 함께 여는 크리스마스 선물\n${siteUrl}`)}`,
    `URL:${siteUrl}`,
    // Ten minutes ahead to get ready, and again at the open.
    ...['-PT10M', 'PT0S'].flatMap((trigger) => [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(SUMMARY)}`,
      `TRIGGER:${trigger}`,
      'END:VALARM',
    ]),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
