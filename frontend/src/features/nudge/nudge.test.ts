import { expect, test } from 'vitest'
import { nudgeBanner, pickNudge, type NudgeState } from './nudge'

const group = { id: 'g1', name: '우리 동아리', memberCount: 3 }
const state = (over: Partial<NudgeState>): NudgeState => ({
  hasCard: true,
  groups: [group, { id: 'g2', name: '가족', memberCount: 2 }],
  sentGift: true,
  phase: 'gifting',
  treeClosed: false,
  ...over,
})

test('no card and no gift shows the gift banner first', () =>
  expect(pickNudge(state({ hasCard: false, sentGift: false }))).toBe('gift'))

test('no card alone, or no card and no group, shows the card banner', () => {
  expect(pickNudge(state({ hasCard: false }))).toBe('card')
  expect(pickNudge(state({ hasCard: false, groups: [], sentGift: false }))).toBe('card')
})

test('after open time a user with a group sees the open banner, card or not', () => {
  expect(pickNudge(state({ phase: 'opened' }))).toBe('open')
  expect(pickNudge(state({ phase: 'opened', hasCard: false, sentGift: false }))).toBe('open')
})

test('a card and a gift show nothing', () => expect(pickNudge(state({}))).toBeNull())

test('past the gift deadline a missing gift no longer nudges, and a closed tree no longer asks for a card', () => {
  expect(pickNudge(state({ phase: 'waiting', sentGift: false }))).toBeNull()
  expect(pickNudge(state({ phase: 'opened', groups: [], hasCard: false, treeClosed: true }))).toBeNull()
})

test('the banners carry the spec copy, pointing gift at the first group and open at /open', () => {
  expect(nudgeBanner(state({ hasCard: false }))).toMatchObject({ text: '아직 카드를 걸지 않았어요', action: '카드 걸기', to: '/cards/new' })
  expect(nudgeBanner(state({ sentGift: false }))).toMatchObject({
    text: '우리 동아리에 아직 선물을 놓지 않았어요',
    action: null,
    to: '/groups/g1',
  })
  expect(nudgeBanner(state({ phase: 'opened' }))).toMatchObject({
    text: '🎁 선물이 열렸어요!',
    action: '열어보기',
    to: '/open',
  })
  expect(nudgeBanner(state({}))).toBeNull()
})

test('a group where I am alone is skipped for the gift and open banners', () => {
  const solo = { id: 'g0', name: '혼자', memberCount: 1 }
  expect(nudgeBanner(state({ sentGift: false, groups: [solo, group] }))).toMatchObject({ to: '/groups/g1' })
  expect(pickNudge(state({ sentGift: false, groups: [solo] }))).toBeNull()
  expect(pickNudge(state({ phase: 'opened', hasCard: false, groups: [solo] }))).toBe('card')
})

test('a banner closed today gives way to the next one', () => {
  const closed = (n: string) => n === 'gift'
  expect(pickNudge(state({ hasCard: false, sentGift: false }), closed)).toBe('card')
  expect(pickNudge(state({ sentGift: false }), closed)).toBeNull()
})
