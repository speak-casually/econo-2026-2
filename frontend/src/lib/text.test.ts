import { expect, test, vi } from 'vitest'
import { countChars, firstChar } from './text'

test('emoji counts as one', () => expect(countChars('🎄🎄')).toBe(2))
test('korean', () => expect(countChars('메리 크리스마스')).toBe(8))

test.each([
  ['🎅산타', '🎅'],
  ['👨‍👩‍👧가족', '👨‍👩‍👧'],
  ['🇰🇷한국', '🇰🇷'],
  ['  루돌프', '루'],
  ['   ', undefined],
])('firstChar(%j) = %j', (s, first) => expect(firstChar(s)).toBe(first))

test('firstChar falls back to the first code point without Intl.Segmenter', () => {
  // Intl's members are not enumerable, so spreading it would drop them all; inherit them instead.
  vi.stubGlobal('Intl', Object.assign(Object.create(Intl), { Segmenter: undefined }))
  try {
    expect(Intl.DateTimeFormat).toBeTypeOf('function')
    expect(firstChar('  🎅산타')).toBe('🎅')
    expect(firstChar('')).toBe(undefined)
  } finally {
    vi.unstubAllGlobals()
  }
})
