import { useState } from 'react'
import { buildIcs, googleCalendarUrl, ICS_FILE_NAME, ICS_OPEN_AT } from './calendar'

export function CalendarButton({ openAt }: { openAt: Date }) {
  const [href] = useState(() =>
    openAt.getTime() === ICS_OPEN_AT.getTime()
      ? `/${ICS_FILE_NAME}`
      : `data:text/calendar;charset=utf-8,${encodeURIComponent(buildIcs(location.origin, openAt, new Date()))}`,
  )
  return (
    <div className="stack" style={{ gap: 6 }}>
      <a href={href} download={ICS_FILE_NAME} className="btn block flex">
        📅 캘린더에 추가
      </a>
      <a href={googleCalendarUrl(location.origin, openAt)} target="_blank" rel="noreferrer" className="muted small" style={{ textAlign: 'center' }}>
        안 열리면 Google 캘린더에 추가
      </a>
    </div>
  )
}
