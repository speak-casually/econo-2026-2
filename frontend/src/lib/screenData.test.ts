import { expect, test, vi } from 'vitest'
import { forgetScreens, keptScreens, onForgetScreens, warmScreen } from './screenData'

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
