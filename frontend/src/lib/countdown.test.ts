import { expect, test } from 'vitest'
import { countdown, formatCountdown } from './countdown'

const openAt = new Date('2026-12-25T12:25:00+09:00')
const before = (ms: number) => new Date(openAt.getTime() - ms)

test('a day and a bit before open shows the hours past 24', () => {
  const left = countdown(openAt, before(((25 * 60 + 2) * 60 + 3) * 1000))
  expect(left).toEqual({ h: 25, m: 2, s: 3, done: false })
  expect(formatCountdown(left)).toBe('25:02:03')
})

test('the last half second still shows 00:00:01', () =>
  expect(formatCountdown(countdown(openAt, before(500)))).toBe('00:00:01'))

test('done at the open time and after, never negative', () => {
  expect(countdown(openAt, openAt)).toEqual({ h: 0, m: 0, s: 0, done: true })
  expect(countdown(openAt, before(-60_000))).toEqual({ h: 0, m: 0, s: 0, done: true })
})
