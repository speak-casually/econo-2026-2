import { expect, test } from 'vitest'
import { countChars, initial } from './text'

test('emoji counts as one', () => expect(countChars('🎄🎄')).toBe(2))
test('korean', () => expect(countChars('메리 크리스마스')).toBe(8))

test.each([
  ['🎅산타', '🎅'],
  ['👨‍👩‍👧가족', '👨‍👩‍👧'],
  ['🇰🇷한국', '🇰🇷'],
  ['  루돌프', '루'],
  ['', ''],
])('initial(%j) = %j', (s, first) => expect(initial(s)).toBe(first))
