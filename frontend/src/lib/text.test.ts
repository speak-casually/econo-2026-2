import { expect, test } from 'vitest'
import { countChars, firstChar } from './text'

test('emoji counts as one', () => expect(countChars('🎄🎄')).toBe(2))
test('korean', () => expect(countChars('메리 크리스마스')).toBe(8))

test.each([
  ['🎄산타', '🎄'],
  ['  루돌프', '루'],
  ['   ', undefined],
])('firstChar(%j) = %j', (s, c) => expect(firstChar(s)).toBe(c))
