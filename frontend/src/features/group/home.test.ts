import { expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { fetchGroup, fetchGroupBoxes, fetchMyGroups, fetchReceivedBoxes, fetchSentBoxes, forgetGroup, lastGroupId, rememberGroup, findMySentBox, giftCandidates, homeAction, houseAction, isUndelivered, myGroupsTarget, openBoxHref, sentHouseIds, type SentBox } from './home'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }))

test('fetchSentBoxes reads the kind and recipient off the outside of each box', async () => {
  const data = [{ box_id: 'seen', gift_boxes: { kind: 'manito', recipient_id: null } }]
  const chain = { select: () => chain, eq: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect(await fetchSentBoxes('r1', 'me')).toEqual([{ id: 'seen', kind: 'manito', recipientId: null }])
})

// Answers each read of the group in turn.
const groupAnswers = (...rounds: (object | null)[]) => {
  for (const round of rounds) {
    const data = { id: 'g1', name: 'g', invite_code: 'c', all_manito: false, group_members: [], gift_rounds: round ? [round] : [] }
    const chain = { select: () => chain, eq: () => chain, order: () => chain, limit: () => chain, maybeSingle: async () => ({ data, error: null }) }
    vi.mocked(supabase.from).mockReturnValueOnce(chain as never)
  }
}
const roundRow = (open_at: string, undelivered: string[] | null = null) => ({ id: 'r1', open_at, draws: undelivered ? [{ undelivered_box_ids: undelivered }] : [] })

test('the first load of a round that has opened draws it, then reads the group again', async () => {
  vi.mocked(supabase.rpc).mockReset().mockResolvedValueOnce({ error: null } as never)
  groupAnswers(roundRow('2020-01-01T00:00:00Z'), roundRow('2020-01-01T00:00:00Z', ['m1']))
  expect((await fetchGroup('g1'))?.round?.undelivered).toEqual(['m1'])
  expect(supabase.rpc).toHaveBeenCalledWith('draw_round', { p_round_id: 'r1' })
})

test('no draw is asked for before the open date, without one, or once drawn', async () => {
  vi.mocked(supabase.rpc).mockReset()
  groupAnswers(roundRow('2099-01-01T00:00:00Z'), null, roundRow('2020-01-01T00:00:00Z', []))
  expect((await fetchGroup('g1'))?.round?.undelivered).toBeNull()
  expect((await fetchGroup('g1'))?.round).toBeNull()
  expect((await fetchGroup('g1'))?.round?.undelivered).toEqual([])
  expect(supabase.rpc).not.toHaveBeenCalled()
})

test('a device clock ahead of the server still shows the group', async () => {
  vi.mocked(supabase.rpc).mockReset().mockResolvedValueOnce({ error: { code: 'P0001', message: 'not_opened_yet' } } as never)
  groupAnswers(roundRow('2020-01-01T00:00:00Z'))
  expect((await fetchGroup('g1'))?.round?.id).toBe('r1')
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
  const data = ['하늘', '23기', '가족', 'Abc', '9기'].map((name, i) => ({ group_id: `g${i}`, groups: { name, group_members: [], gift_rounds: [] } }))
  const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect((await fetchMyGroups('me')).map((g) => g.name)).toEqual(['9기', '23기', '가족', '하늘', 'Abc'])
})

test('fetchMyGroups counts the members of each of my groups and gives its newest open date', async () => {
  const data = [
    { group_id: 'g1', groups: { name: '단짝', group_members: [{ user_id: 'me' }, { user_id: 'b' }], gift_rounds: [{ open_at: '2027-01-10T11:00:00Z' }, { open_at: '2026-01-10T11:00:00Z' }] } },
    { group_id: 'g2', groups: { name: '혼자', group_members: [{ user_id: 'me' }], gift_rounds: [] } },
  ]
  const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (f: (v: unknown) => unknown) => f({ data, error: null }) }
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  expect(await fetchMyGroups('me')).toEqual([
    { id: 'g1', name: '단짝', memberCount: 2, openAt: new Date('2027-01-10T11:00:00Z') },
    { id: 'g2', name: '혼자', memberCount: 1, openAt: null },
  ])
})

const sent: SentBox[] = [
  { id: 'manito', kind: 'manito', recipientId: 'b' },
  { id: 'to-c', kind: 'designated', recipientId: 'c' },
]

test('findMySentBox finds the designated box to that person, never my manito box even once drawn', () => {
  expect(findMySentBox(sent, 'c')).toBe('to-c')
  expect(findMySentBox(sent, 'b')).toBeNull()
})

test('sentHouseIds lists the houses I put a designated box at, never my manito', () => expect(sentHouseIds(sent)).toEqual(['c']))

test('a gift can go to any member but me, and a member I already gave to is marked', () => {
  const group = { id: 'g1', name: 'g', inviteCode: 'c', allManito: false, round: null, members: ['me', 'b', 'c'].map((userId) => ({ userId, nickname: userId, avatarPath: null })) }
  expect(giftCandidates(sent, group, 'me').map((c) => [c.member.userId, c.sent])).toEqual([['b', false], ['c', true]])
})

test('isUndelivered', () => {
  const round = (undelivered: string[] | null) => ({ id: 'r', openAt: new Date(), undelivered })
  expect(isUndelivered(null, 'box')).toBe(false)
  expect(isUndelivered(round(null), 'box')).toBe(false)
  expect(isUndelivered(round(['other']), 'box')).toBe(false)
  expect(isUndelivered(round(['box']), 'box')).toBe(true)
  expect(isUndelivered(round(['box']), null)).toBe(false)
})

test('the group home offers nothing before a date, the manito gift until it opens, then 선물 열기', () => {
  expect(homeAction('none', 'g1', null)).toBeNull()
  expect(homeAction('gifting', 'g1', null)).toEqual({ label: '🎁 마니또 선물 보내기', to: '/groups/g1/gifts/new' })
  expect(homeAction('gifting', 'g1', 'm1')).toEqual({ label: '🎁 마니또 선물 수정하기', to: '/groups/g1/gifts/m1/edit' })
  expect(homeAction('opened', 'g1', 'm1')).toEqual({ label: '선물 열기', to: '/groups/g1/open' })
})

test('house button', () => {
  expect(houseAction('gifting', 'g1', 'b', 'me', null)).toEqual({ label: '선물 상자 만들기', to: '/groups/g1/gifts/new?to=b' })
  expect(houseAction('gifting', 'g1', 'b', 'me', 'x1')).toEqual({
    label: '이미 선물을 놓았어요 · 수정하기',
    to: '/groups/g1/gifts/x1/edit',
  })
  expect(houseAction('gifting', 'g1', 'me', 'me', null)).toBeNull()
  expect(houseAction('none', 'g1', 'b', 'me', null)).toBeNull()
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
  expect(await fetchReceivedBoxes('r1', 'typo')).toEqual([])
})

test('openBoxHref starts the open page on that box', () => {
  expect(openBoxHref('g1', 'b 1')).toBe('/groups/g1/open?box=b%201')
})

