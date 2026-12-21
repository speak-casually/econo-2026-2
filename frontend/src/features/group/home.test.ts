import { expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { fetchDraws, fetchGroupBoxes, fetchMyGroups, fetchReceivedBoxes, fetchSentBoxes, forgetGroup, lastGroupId, rememberGroup, findMySentBox, giftCandidates, homeActions, houseAction, isUndelivered, myGroupsTarget, openBoxHref, sentHouseIds, sentToMembers, type SentBox } from './home'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn() } }))

test('fetchSentBoxes skips a box whose outside RLS hides', async () => {
  const data = [
    { box_id: 'seen', gift_boxes: { group_id: 'g1', kind: 'manito', recipient_id: null } },
    { box_id: 'hidden', gift_boxes: null },
  ]
  const chain = { select: () => chain, eq: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect(await fetchSentBoxes('me')).toEqual([{ id: 'seen', groupId: 'g1', kind: 'manito', recipientId: null }])
})

test('fetchGroupBoxes groups the box outsides by the house they sit at', async () => {
  const row = (id: string, recipient_id: string) => ({ id, recipient_id, box_color: 'red', ribbon_color: 'gold', stickers: [], opened_at: null })
  const data = [row('1', 'a'), row('2', 'b'), row('3', 'a')]
  const chain = { select: () => chain, eq: () => chain, not: () => chain, order: () => chain, range: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  const byHouse = await fetchGroupBoxes('g1')
  expect(Object.keys(byHouse)).toEqual(['a', 'b'])
  expect(byHouse.a.map((b) => b.id)).toEqual(['1', '3'])
  expect(byHouse.b[0]).toEqual({ id: '2', boxColor: 'red', ribbonColor: 'gold', stickers: [], face: null, openedAt: null })
})

test('fetchGroupBoxes reads past the 1000 rows the server gives at a time', async () => {
  const all = Array.from({ length: 2300 }, (_, i) => ({ id: `${i}`, recipient_id: `u${i % 100}`, box_color: 'red', ribbon_color: 'gold', stickers: [], opened_at: null }))
  let page: unknown[] = []
  const chain = {
    select: () => chain,
    eq: () => chain,
    not: () => chain,
    order: () => chain,
    range: (from: number, to: number) => {
      page = all.slice(from, Math.min(to + 1, from + 1000))
      return chain
    },
    then: (f: (v: unknown) => unknown) => f({ data: page, error: null }),
  }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  const byHouse = await fetchGroupBoxes('g1')
  expect(Object.values(byHouse).flat()).toHaveLength(2300)
  expect(byHouse.u99).toHaveLength(23)
})

test('fetchMyGroups lists groups by name, in Korean order and with numbers by value', async () => {
  const data = ['하늘', '23기', '가족', 'Abc', '9기'].map((name, i) => ({ group_id: `g${i}`, groups: { name, group_members: [] } }))
  const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect((await fetchMyGroups('me')).map((g) => g.name)).toEqual(['9기', '23기', '가족', '하늘', 'Abc'])
})

test('fetchMyGroups counts the members of each of my groups', async () => {
  const data = [
    { group_id: 'g1', groups: { name: '단짝', group_members: [{ user_id: 'me' }, { user_id: 'b' }, { user_id: 'c' }] } },
    { group_id: 'g2', groups: { name: '혼자', group_members: [{ user_id: 'me' }] } },
  ]
  const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect(await fetchMyGroups('me')).toEqual([
    { id: 'g1', name: '단짝', memberCount: 3 },
    { id: 'g2', name: '혼자', memberCount: 1 },
  ])
})

const sent: SentBox[] = [
  { id: 'to-b-in-g2', groupId: 'g2', kind: 'designated', recipientId: 'b' },
  { id: 'manito-g1', groupId: 'g1', kind: 'manito', recipientId: 'b' },
  { id: 'to-c-in-g1', groupId: 'g1', kind: 'designated', recipientId: 'c' },
]

test('findMySentBox finds the designated box to that person in that group', () =>
  expect(findMySentBox(sent, 'g1', 'c')).toBe('to-c-in-g1'))

test('findMySentBox skips a box to the same person in another group', () =>
  expect(findMySentBox(sent, 'g1', 'b')).toBeNull())

test('findMySentBox skips my manito box even after the draw gave it a recipient', () =>
  expect(findMySentBox([sent[1]], 'g1', 'b')).toBeNull())

test('sentHouseIds lists the houses in this group I put a designated box at, never my manito', () =>
  expect(sentHouseIds(sent, 'g1')).toEqual(['c']))

test('a gift can go to any member but me, and a member I already gave to is marked', () => {
  const group = { id: 'g1', name: 'g', inviteCode: 'c', allManito: false, members: ['me', 'a', 'b'].map((userId) => ({ userId, nickname: userId, avatarPath: null })) }
  const mine: SentBox[] = [
    { id: '1', groupId: 'g1', kind: 'designated', recipientId: 'a' },
    { id: '2', groupId: 'other', kind: 'designated', recipientId: 'b' },
  ]
  expect(giftCandidates(mine, group, 'me').map((c) => [c.member.userId, c.sent])).toEqual([['a', true], ['b', false]])
})

test('sentToMembers lists who got my boxes in this group, the drawn manito included, in member order', () => {
  const member = (userId: string) => ({ userId, nickname: userId, avatarPath: null })
  const group = { id: 'g1', name: 'g', inviteCode: 'c', allManito: false, members: ['a', 'b', 'c', 'd'].map(member) }
  const toDInG2: SentBox = { id: 'to-d-in-g2', groupId: 'g2', kind: 'designated', recipientId: 'd' }
  expect(sentToMembers([...sent, toDInG2], group).map((m) => m.userId)).toEqual(['b', 'c'])
  expect(sentToMembers([{ id: 'undrawn', groupId: 'g1', kind: 'manito', recipientId: null }], group)).toEqual([])
})

test('isUndelivered', () => {
  expect(isUndelivered(null, 'box')).toBe(false)
  expect(isUndelivered({ undeliveredBoxIds: [] }, 'box')).toBe(false)
  expect(isUndelivered({ undeliveredBoxIds: ['other'] }, 'box')).toBe(false)
  expect(isUndelivered({ undeliveredBoxIds: ['box'] }, 'box')).toBe(true)
  expect(isUndelivered({ undeliveredBoxIds: ['box'] }, null)).toBe(false)
})

test('before the deadline: send a new manito gift, or edit mine, and invite', () => {
  expect(homeActions('gifting', 'g1', null)).toEqual([
    { kind: 'link', label: '🎁 마니또 선물 보내기', to: '/groups/g1/gifts/new' },
    { kind: 'invite' },
  ])
  expect(homeActions('gifting', 'g1', 'm1')).toEqual([
    { kind: 'link', label: '🎁 마니또 선물 수정하기', to: '/groups/g1/gifts/m1/edit' },
    { kind: 'invite' },
  ])
})

test('after the deadline the gift and invite buttons go away; after open_at only 선물 열기', () => {
  expect(homeActions('waiting', 'g1', 'm1')).toEqual([])
  expect(homeActions('opened', 'g1', 'm1')).toEqual([{ kind: 'link', label: '선물 열기', to: '/groups/g1/open' }])
})

test('house button', () => {
  expect(houseAction('gifting', 'g1', 'b', 'me', null)).toEqual({ label: '선물 상자 만들기', to: '/groups/g1/gifts/new?to=b' })
  expect(houseAction('gifting', 'g1', 'b', 'me', 'x1')).toEqual({
    label: '이미 선물을 놓았어요 · 수정하기',
    to: '/groups/g1/gifts/x1/edit',
  })
  expect(houseAction('gifting', 'g1', 'me', 'me', null)).toBeNull()
  expect(houseAction('waiting', 'g1', 'b', 'me', null)).toBeNull()
  expect(houseAction('opened', 'g1', 'b', 'me', 'x1')).toBeNull()
})

test('내 그룹 goes to group create, or straight into the first group', () => {
  expect(myGroupsTarget([])).toBe('/groups/new')
  expect(myGroupsTarget([{ id: 'g1', name: 'A' }])).toBe('/groups/g1')
  const two = [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }]
  expect(myGroupsTarget(two)).toBe('/groups/g1')
})

test('the last group is kept per account, and forgotten only when that very group is gone', () => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  })
  rememberGroup('me', 'g1')
  expect(lastGroupId('me')).toBe('g1')
  expect(lastGroupId('someone else')).toBeNull()
  forgetGroup('me', 'g2')
  expect(lastGroupId('me')).toBe('g1')
  forgetGroup('me', 'g1')
  expect(lastGroupId('me')).toBeNull()
  vi.unstubAllGlobals()
})

test('fetchReceivedBoxes finds no box for a member id in the URL that is not a uuid', async () => {
  const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (f: (v: unknown) => unknown) => f({ data: null, error: { code: '22P02' } }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect(await fetchReceivedBoxes('g1', 'typo')).toEqual([])
})

test('openBoxHref starts the open page on that box', () => {
  expect(openBoxHref('g1', 'b 1')).toBe('/groups/g1/open?box=b%201')
})

test('fetchDraws maps draws by group id and returns an empty map when the pending table is missing', async () => {
  const okChain = {
    select: () => ({
      then: (f: (v: unknown) => unknown) =>
        f({
          data: [
            { group_id: 'g1', undelivered_box_ids: ['m1'] },
            { group_id: 'g2', undelivered_box_ids: [] },
          ],
          error: null,
        }),
    }),
  }
  vi.mocked(supabase.from).mockReturnValueOnce(okChain as never)
  expect(await fetchDraws()).toEqual({
    g1: { undeliveredBoxIds: ['m1'] },
    g2: { undeliveredBoxIds: [] },
  })

  const missingChain = {
    select: () => ({
      then: (f: (v: unknown) => unknown) => f({ data: null, error: { code: 'PGRST205', message: 'missing' } }),
    }),
  }
  vi.mocked(supabase.from).mockReturnValueOnce(missingChain as never)
  expect(await fetchDraws()).toEqual({})
})
