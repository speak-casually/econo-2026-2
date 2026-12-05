import { useState } from 'react'
import { buildIcs, ICS_FILE_NAME, ICS_OPEN_AT } from './calendar'

export function CalendarButton({ openAt }: { openAt: Date }) {
  const [href] = useState(() =>
    openAt.getTime() === ICS_OPEN_AT.getTime()
      ? `/${ICS_FILE_NAME}`
      : `data:text/calendar;charset=utf-8,${encodeURIComponent(buildIcs(location.origin, openAt, new Date()))}`,
  )
  return (
    <a href={href} download={ICS_FILE_NAME} className="rounded-lg border bg-surface py-2 text-center text-sm font-semibold">
      📅 캘린더에 추가
    </a>
  )
}
