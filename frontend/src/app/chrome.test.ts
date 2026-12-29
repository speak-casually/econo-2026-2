import { expect, test } from 'vitest'
import { chromeFor } from './chrome'

test('a fixed path wins over a parameter in the same place', () => {
  expect(chromeFor('/cards/abc')).toMatchObject({ title: '카드 보기', tab: 'groups' })
  expect(chromeFor('/groups/new')).toMatchObject({ title: '그룹 만들기', back: '/' })
  expect(chromeFor('/groups/g1')).toMatchObject({ title: '그룹', tab: 'groups' })
})

test('back leads to the parent with this address filled in', () => {
  expect(chromeFor('/groups/g1/members/u2').back).toBe('/groups/g1')
  expect(chromeFor('/groups/g1/members/u2/cards/new')).toMatchObject({ title: '카드 꾸미기', back: '/groups/g1/members/u2', tab: null })
  expect(chromeFor('/groups/g1/gifts/b3/edit').back).toBe('/groups/g1')
  expect(chromeFor('/groups/g1/open').back).toBe('/groups/g1')
  expect(chromeFor('/open')).toMatchObject({ title: '개봉까지', back: '/', backToPrevious: true, tab: 'groups' })
  expect(chromeFor('/cards/c9/edit').back).toBe('/cards/c9')
  expect(chromeFor('/credits').back).toBe('/me')
  expect(chromeFor('/inquiry').back).toBe('/me')
})

test('top-level screens have no back button', () => {
  for (const path of ['/', '/me', '/login', '/contact/setup', '/profile/setup', '/groups/g1', '/g/ab12cd34'])
    expect(chromeFor(path).back).toBeUndefined()
})

test('the tab bar is hidden where a screen is a task of its own', () => {
  for (const path of ['/', '/login', '/auth/callback', '/contact/setup', '/profile/setup', '/g/ab12cd34', '/groups/g1/gifts/new', '/admin', '/inquiry'])
    expect(chromeFor(path).tab).toBeNull()
  expect(chromeFor('/contact/setup')).toEqual({ title: '알림 연락처 등록', tab: null, back: undefined })
})

test('the landing screen hides both the tab bar and the guide button', () => {
  expect(chromeFor('/')).toEqual({ title: 'Eveday', tab: null, hideGuide: true, back: undefined })
  expect(chromeFor('/groups').hideGuide).toBeUndefined()
})

test('an unknown address gets the bare 404 chrome', () => {
  expect(chromeFor('/nope/at/all')).toEqual({ title: '', tab: null, back: undefined })
})

test('only the admin dashboard is wide', () => {
  expect(chromeFor('/admin').wide).toBe(true)
  expect(chromeFor('/me').wide).toBeUndefined()
})

test('group create, open and a card go back to the screen they were opened from', () => {
  expect(chromeFor('/groups/new').backToPrevious).toBe(true)
  expect(chromeFor('/open').backToPrevious).toBe(true)
  expect(chromeFor('/cards/abc').backToPrevious).toBe(true)
  for (const path of ['/groups/g1/members/u2', '/groups/g1/gifts/new', '/groups/g1/open', '/cards/c9/edit', '/credits'])
    expect(chromeFor(path).backToPrevious).toBeUndefined()
})
