// "12/25 12:25" in KST.
export const formatKst = (d: Date): string => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Seoul',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  )
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`
}

const kst = (d: Date) => new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString()

// "2027. 1. 10." in KST, for a day that may be in another year.
export const formatKstDay = (d: Date): string => `${kst(d).slice(0, 10).split('-').map(Number).join('. ')}.`

// What <input type="date"> and <input type="time"> hold, in KST, and back. null when either is empty.
export const kstInputs = (d: Date): { date: string; time: string } => ({ date: kst(d).slice(0, 10), time: kst(d).slice(11, 16) })
export function fromKstInputs(date: string, time: string): Date | null {
  const d = new Date(`${date}T${time}:00+09:00`)
  return date && time && !Number.isNaN(d.getTime()) ? d : null
}
