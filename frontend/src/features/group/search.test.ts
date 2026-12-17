import { expect, test } from 'vitest'
import { matchNickname } from './search'

const find = (names: string[], q: string) => matchNickname(names, q, (n) => n)

test('a search matches any part of a nickname, whatever the case or spacing', () => {
  const names = ['크리스마스 요정', 'Alex', '민지']
  expect(find(names, '마스요')).toEqual(['크리스마스 요정'])
  expect(find(names, 'aLE')).toEqual(['Alex'])
  expect(find(names, '없는이름')).toEqual([])
})

test('an empty search keeps everyone', () => {
  expect(find(['민지', '준호'], '  ')).toEqual(['민지', '준호'])
})

test('Hangul taken apart on one side still matches', () => {
  expect(find(['민지'.normalize('NFD')], '민지')).toHaveLength(1)
})
