import { expect, test, vi } from 'vitest'
import { CHROME } from '../app/chrome'
import { HAND_FONTS, preloadHandFonts } from './fonts'

test('every app bar title is among the preloaded glyphs', () => {
  const missing = Object.values(CHROME).flatMap((c) => [...c.title]).filter((c) => !__APP_GLYPHS__.includes(c))
  expect(missing).toEqual([])
})

test('both handwritten fonts are asked for those glyphs, and a failed load is swallowed', async () => {
  const load = vi.fn().mockRejectedValue(new Error('offline'))
  preloadHandFonts({ load }, '눈')
  expect(load.mock.calls).toEqual(HAND_FONTS.map((font) => [font, '눈']))
  await Promise.resolve()
})
