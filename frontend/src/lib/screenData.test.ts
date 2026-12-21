import { expect, test, vi } from 'vitest'
import { correctScreens, forgetScreens, keepFor, keptScreens, onForgetScreens, warmScreen } from './screenData'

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

test('warmScreen keeps what it loads once, and not what a write overtook or a failure', async () => {
  forgetScreens()
  const load = vi.fn(async () => ({ cards: 1 }))
  const [first, second] = await Promise.all([warmScreen('cards:random', load), warmScreen('cards:random', load)])
  expect([first, second]).toEqual([{ cards: 1 }, null])
  expect(keptScreens().get('cards:random')?.data).toEqual({ cards: 1 })
  expect(await warmScreen('cards:random', load)).toBeNull()
  expect(load).toHaveBeenCalledTimes(1)

  let answer: (data: number) => void = () => {}
  const overtaken = warmScreen('me:1', () => new Promise<number>((resolve) => (answer = resolve)))
  forgetScreens()
  answer(1)
  await overtaken
  expect(keptScreens().has('me:1')).toBe(false)

  expect(await warmScreen('group:1', () => Promise.reject(new Error('offline')))).toBeNull()
  expect(keptScreens().has('group:1')).toBe(false)
  expect(await warmScreen('group:1', async () => 2)).toBe(2)
  forgetScreens()
})

test('onForgetScreens notifies subscribers on forgetScreens and stops after unsubscribe', () => {
  const spy = vi.fn()
  const stop = onForgetScreens(spy)
  forgetScreens()
  expect(spy).toHaveBeenCalledTimes(1)
  stop()
  forgetScreens()
  expect(spy).toHaveBeenCalledTimes(1)
})
