import { expect, test, vi } from 'vitest'
import { correctScreens, forgetScreens, keepFor } from './screenData'

test('keepFor asks once within the time, and again after it, after a failure, and after a write', async () => {
  vi.useFakeTimers()
  const ask = vi.fn(async () => 1)
  await Promise.all([keepFor('count', 1000, ask), keepFor('count', 1000, ask)])
  expect(ask).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1000)
  await keepFor('count', 1000, ask)
  expect(ask).toHaveBeenCalledTimes(2)
  forgetScreens()
  ask.mockRejectedValueOnce(new Error('offline'))
  await expect(keepFor('count', 1000, ask)).rejects.toThrow('offline')
  expect(await keepFor('count', 1000, ask)).toBe(1)
  expect(ask).toHaveBeenCalledTimes(4)
  vi.useRealTimers()
})

test('keepFor asks again after a failure that a correction overlapped', async () => {
  forgetScreens()
  let fail: (reason: Error) => void = () => {}
  const first = keepFor('mine', 1000, () => new Promise<number>((_, reject) => (fail = reject)))
  correctScreens((_, entry) => entry)
  fail(new Error('offline'))
  await expect(first).rejects.toThrow('offline')
  expect(await keepFor('mine', 1000, async () => 1)).toBe(1)
  forgetScreens()
})
