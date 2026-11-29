// The 12/25 open as an iCalendar file (RFC 5545), for people with no notify channel to add to their calendar.

const SUMMARY = 'Christmas Gift For You 선물 개봉'
const DURATION_MS = 30 * 60 * 1000

export const ICS_FILE_NAME = 'christmas-gift-for-you.ics'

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
    `DESCRIPTION:${escapeText(`12/25 12:25, 함께 여는 크리스마스 선물\n${siteUrl}`)}`,
    `URL:${siteUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(SUMMARY)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
