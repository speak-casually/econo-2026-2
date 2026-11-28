import { expect, test } from 'vitest'
import { countChars } from './text'

test('emoji counts as one', () => expect(countChars('🎄🎄')).toBe(2))
test('korean', () => expect(countChars('메리 크리스마스')).toBe(8))
