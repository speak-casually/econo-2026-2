import { useEffect, useState } from 'react'

export type Countdown = { h: number; m: number; s: number; done: boolean }

// Whole seconds left, rounded up, so the last second shows 00:00:01 and done flips exactly at target.
export function countdown(target: Date, now: Date): Countdown {
  const left = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 1000))
  return { h: Math.floor(left / 3600), m: Math.floor(left / 60) % 60, s: left % 60, done: left === 0 }
}

export const formatCountdown = ({ h, m, s }: Countdown): string =>
  [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')

// Ticks every second until done, then stops.
export function useCountdown(target: Date): Countdown {
  const [now, setNow] = useState(() => new Date())
  const left = countdown(target, now)
  useEffect(() => {
    if (left.done) return
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [left.done])
  return left
}
