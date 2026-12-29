import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { NotifySheetContext } from '../features/notify/notify'
import { giftHex } from '../features/gift/gift'
import type { Round } from '../features/group/home'
import { houseCardsKey, type HouseCards, type TreeCard } from '../features/tree/api'
import { keptScreens } from '../lib/screenData'
import { msUntilNextKstDay, type Phase } from '../lib/time'
import { GroupHomeView, HouseView, type GroupHome } from './GroupHomePage'

// The map is drawn right after the rest of the screen, and a static render stops before that: draw it at once.
vi.mock('../lib/usePainted', () => ({ usePainted: () => true }))

const me = { userId: 'me', nickname: '루돌프', avatarPath: null }
const friend = { userId: 'f', nickname: '산타', avatarPath: null }

const HOUR = 60 * 60 * 1000
// The views read the phase off the clock, so each phase is an open time around now.
const roundAt = (phase: Phase, undelivered: string[] | null = null): Round | null =>
  phase === 'none' ? null : { id: 'r1', openAt: new Date(Date.now() + (phase === 'opened' ? -1 : HOUR)), undelivered }

const home = (over: Partial<GroupHome['group']> = {}, phase: Phase = 'gifting'): GroupHome => ({
  group: { id: 'g1', name: '우리 동아리', inviteCode: 'ab12cd34', allManito: false, members: [me], round: roundAt(phase), ...over },
  leader: friend,
  myGroups: [{ id: 'g1', name: '우리 동아리', memberCount: 1, openAt: null }],
  myManitoBoxId: null,
  boxes: {},
  sentTo: [],
  notOpen: false,
  notifyFallback: null,
})

const html = (ui: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>)

const text = (ui: React.ReactNode) =>
  renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

test('a group I just made shows the empty state with 초대하기 instead of the map', () => {
  const shown = text(<GroupHomeView home={home()} me="me" />)
  expect(shown).toContain('아직 아무도 없어요. 친구를 초대해야 선물을 주고받을 수 있어요')
  expect(shown).toContain('초대하기')
  expect(shown).not.toContain('내 집')
})

test('an all-manito group alone shows its own empty copy', () =>
  expect(text(<GroupHomeView home={home({ allManito: true })} me="me" />)).toContain(
    '친구를 초대해야 내 마니또 선물이 전달돼요',
  ))

test('alone after the open, a friend can still be invited', () => {
  const shown = text(<GroupHomeView home={home({}, 'opened')} me="me" />)
  expect(shown).toContain('초대하기')
  expect(shown).toContain('선물 열기')
})

test('without a date the leader sets it and the others read who will', () => {
  const group = home({ members: [me, friend] }, 'none')
  const leader = text(<GroupHomeView home={{ ...group, leader: me }} me="me" />)
  expect(leader).toContain('개봉일 정하기')
  expect(leader).not.toContain('마니또 선물')
  const member = text(<GroupHomeView home={group} me="me" />)
  expect(member).toContain('산타님이 개봉일을 정하면 선물을 보낼 수 있어요')
  expect(member).toContain('개봉일 미정')
  expect(member).not.toContain('개봉일 정하기')
})

test('while gifts are being sent the date shows to all, and only the leader can change it', () => {
  const openAt = new Date('2099-12-25T12:25:00+09:00')
  const group = home({ members: [me, friend], round: { id: 'r1', openAt, undelivered: null } })
  const leader = html(<GroupHomeView home={{ ...group, leader: me }} me="me" />)
  expect(leader).toContain('12/25 12:25 개봉')
  expect(leader).toMatch(/마니또 선물 보내기.*선물, 언제 함께 열까요\?/s)
  const member = html(<GroupHomeView home={group} me="me" />)
  expect(member).toContain('12/25 12:25 개봉')
  expect(member).not.toContain('언제 함께 열까요')
})

test('with a friend the map shows each house, mine as 내 집', () => {
  const shown = text(<GroupHomeView home={home({ members: [me, friend] })} me="me" />)
  expect(shown).toContain('내 집')
  expect(shown).toContain('산타')
  expect(shown).not.toContain('아직 아무도 없어요')
})

test('a house draws each box in its own colors, with no count', () => {
  const look = (id: string, boxColor: string, ribbonColor: string) => ({ id, boxColor, ribbonColor, stickers: [], face: null, openedAt: null })
  const house = {
    // A fixed time with no 4 in it: the lock copy shows it, and a clock time like 18:42 would match.
    group: home({ members: [me, friend], round: { id: 'r1', openAt: new Date('2099-12-25T12:25:00+09:00'), undelivered: null } }).group,
    owner: friend,
    boxes: [look('a', 'green', 'silver'), look('b', 'navy', 'white'), look('c', 'red', 'gold'), look('d', 'pink', 'gold')],
    past: [],
    sentBoxId: null,
    notOpen: false,
  }
  const markup = renderToStaticMarkup(
    <MemoryRouter>
      <HouseView house={house} me="me" />
    </MemoryRouter>,
  )
  expect(text(<HouseView house={house} me="me" />)).toContain('산타님의 트리에 걸린 카드')
  for (const hex of [giftHex('box', 'green'), giftHex('ribbon', 'silver'), giftHex('box', 'navy'), giftHex('ribbon', 'white'), giftHex('box', 'pink')]) {
    expect(markup).toContain(`fill="${hex}"`)
  }
  expect(text(<HouseView house={house} me="me" />)).not.toMatch(/4/)
})

test("a house shows a box's stickers, an old emoji sticker included, and the drawing on its wrapping", () => {
  const box = {
    id: 'a',
    boxColor: 'green',
    ribbonColor: 'red',
    stickers: [{ id: 'star', x: 0.3, y: 0.6 }, { id: 'heart', x: 0.7, y: 0.8 }],
    face: 'sender/face.png',
    openedAt: null,
  }
  const markup = renderToStaticMarkup(
    <MemoryRouter>
      <HouseView house={houseOf('gifting', { boxes: [box] })} me="me" />
    </MemoryRouter>,
  )
  expect(markup.match(/class="gsk"/g)).toHaveLength(2)
  expect(markup).toContain('❤️')
  expect(markup).toMatch(/<image href="[^"]*gift-faces\/sender\/face\.png"/)
  expect(markup).toContain('aria-label="트리 아래 놓인 선물 상자들"')
})

const houseOf = (phase: Phase, over: Partial<Parameters<typeof HouseView>[0]['house']> = {}) => ({
  group: home({ members: [me, friend] }, phase).group,
  owner: friend,
  boxes: [],
  past: [],
  sentBoxId: null,
  notOpen: false,
  ...over,
})

test("a friend's house offers a gift until the open, and a profile report always", () => {
  const before = text(<HouseView house={houseOf('gifting')} me="me" />)
  expect(before).toContain('선물 상자 만들기')
  expect(before).toContain('프로필 신고')
  expect(before).toContain('까지 잠겨 있어요')
  for (const phase of ['none', 'opened'] as const) {
    const after = text(<HouseView house={houseOf(phase)} me="me" />)
    expect(after).not.toContain('선물 상자 만들기')
    expect(after).not.toContain('잠겨 있어요')
    expect(after).toContain('프로필 신고')
  }
  expect(text(<HouseView house={houseOf('none')} me="me" />)).toContain('개봉일이 정해지면 선물을 놓을 수 있어요')
})

test('지난 선물 shows in my own house once there are any', () => {
  const past = [{ id: 'p', round: { id: 'r0', openAt: new Date(0) }, kind: 'designated' as const, boxColor: 'red', ribbonColor: 'gold', stickers: [], face: null, openedAt: null }]
  expect(text(<HouseView house={houseOf('none', { owner: me, past })} me="me" />)).toContain('지난 선물')
  expect(text(<HouseView house={houseOf('none', { owner: me })} me="me" />)).not.toContain('지난 선물')
})

test("before the service opens a friend's house offers no gift, only the opening date, and no report", () => {
  const markup = html(<HouseView house={houseOf('gifting', { notOpen: true })} me="me" />)
  const shown = text(<HouseView house={houseOf('gifting', { notOpen: true })} me="me" />)
  expect(shown).not.toContain('선물 상자 만들기')
  expect(shown).toContain('12/21에 열려요')
  expect(markup).toMatch(/<button type="button" disabled="" class="btn primary w-full">12\/21에 열려요<\/button>/)
  expect(markup).toMatch(/<button type="button" disabled=""[^>]*>.*?프로필 신고<\/button>/)
})

test('before the service opens the group home shows the opening date instead of the manito gift link', () => {
  const shown = text(<GroupHomeView home={{ ...home({ members: [me, friend] }), notOpen: true }} me="me" />)
  expect(shown).not.toContain('마니또 선물 보내기')
  expect(shown).not.toContain('집을 눌러 선물 상자를 놓아 보세요')
  expect(shown).toContain('12/21에 열려요')
  expect(shown).toContain('초대하기')
})

test('my own house has no gift button and no report', () => {
  const shown = text(<HouseView house={houseOf('gifting', { owner: me })} me="me" />)
  expect(shown).toContain('내 트리에 걸린 카드')
  expect(shown).not.toContain('선물 상자 만들기')
  expect(shown).not.toContain('프로필 신고')
})

test('the map marks the house I gave to, with no number of gifts', () => {
  const look = (id: string) => ({ id, boxColor: 'pink', ribbonColor: 'silver', stickers: [], face: null, openedAt: null })
  const empty = { ...home({ members: [me, friend] }), sentTo: ['f'] }
  const h = { ...empty, boxes: { f: [look('a'), look('b'), look('c')] } }
  const markup = html(<GroupHomeView home={h} me="me" />)
  expect(markup).toContain('산타의 집, 내가 선물을 놓은 집')
  // The words on the screen are the same with three boxes as with none.
  expect(text(<GroupHomeView home={h} me="me" />)).toBe(text(<GroupHomeView home={empty} me="me" />))
})

test('the group name always opens my groups: to switch with a second group, or to make one with the first', () => {
  const one = text(<GroupHomeView home={home()} me="me" />)
  expect(one).toContain('그룹 만들기')
  expect(one).toContain('그룹 이름을 눌러 새 그룹을 만들 수 있어요')
  expect(one).not.toContain('다른 그룹으로 이동')
  const two = { ...home(), myGroups: [{ id: 'g1', name: '우리 동아리', memberCount: 1, openAt: null }, { id: 'g2', name: '단짝들', memberCount: 3, openAt: null }] }
  const shown = text(<GroupHomeView home={two} me="me" />)
  expect(shown).toContain('다른 그룹으로 이동')
  expect(shown).toContain('그룹 이름을 눌러 다른 그룹을 선택할 수 있어요')
  // The list itself waits in the sheet.
  expect(shown).not.toContain('단짝들')
})

test('after the open everyone gets 선물 열기, and the leader the next date', () => {
  const opened = home({ members: [me, friend] }, 'opened')
  expect(text(<GroupHomeView home={opened} me="me" />)).toContain('선물 열기')
  expect(text(<GroupHomeView home={opened} me="me" />)).not.toContain('다음 특별한 날을 정해볼까요?')
  expect(text(<GroupHomeView home={{ ...opened, leader: me }} me="me" />)).toContain('다음 특별한 날을 정해볼까요?')
})

test('an undelivered manito box shows the notice once the draw ran', () => {
  const drawn = (undelivered: string[] | null) =>
    text(<GroupHomeView home={{ ...home({ members: [me, friend], round: roundAt('opened', undelivered) }), myManitoBoxId: 'm1' }} me="me" />)
  expect(drawn(['m1'])).toContain('받을 사람이 없어 전달되지 않았어요')
  expect(drawn(null)).not.toContain('전달되지 않았어요')
})

test('with no contact for the 12/25 notice, the banner offers the contact sheet', () => {
  const sheet = { open: async () => true, closes: 0, checkedFor: null }
  const shown = text(
    <NotifySheetContext value={sheet}>
      <GroupHomeView home={{ ...home(), notifyFallback: 'banner' }} me="me" />
    </NotifySheetContext>,
  )
  expect(shown).toContain('12/25 알림을 받을 연락처가 없어요')
  expect(shown).toContain('연락처 등록하기')
})

test('there is no calendar button, with or without a contact', () => {
  expect(text(<GroupHomeView home={home()} me="me" />)).not.toContain('캘린더')
  expect(text(<GroupHomeView home={home()} me="me" />)).not.toContain('연락처 등록하기')
})

test('boxes past the pile ride in the sleigh, each in its own colors, and only my own sleigh opens once boxes do', () => {
  const look = (i: number) => ({ id: `b${i}`, boxColor: i === 10 ? 'ochre' : 'green', ribbonColor: 'red', stickers: [], face: null, openedAt: null })
  const boxes = Array.from({ length: 15 }, (_, i) => look(i))
  const mine = { ...houseOf('opened', { boxes }), owner: me }
  const markup = html(<HouseView house={mine} me="me" />)
  // The first box past the pile shows in the sleigh as its sender made it.
  expect(markup).toContain(`fill="${giftHex('box', 'ochre')}"`)
  expect(markup).toContain('aria-label="썰매에 실린 선물 상자들"')
  // Only the pile's boxes are buttons in the room; the sleigh's open from its sheet.
  expect(markup.match(/class="roombox"/g)).toHaveLength(10)
  // A friend's house, or mine before the boxes open, shows the sleigh but nothing to press.
  expect(html(<HouseView house={houseOf('opened', { boxes })} me="me" />)).not.toContain('썰매에 실린')
  expect(html(<HouseView house={{ ...houseOf('gifting', { boxes }), owner: me }} me="me" />)).not.toContain('썰매에 실린')
})

const cardBy = (userId: string, i = 0): TreeCard => ({
  id: `c-${userId}-${i}`,
  userId,
  groupId: 'g1',
  houseId: 'f',
  template: 'tree',
  drawingPath: null,
  stickers: [],
  letter: '편지',
  likeCount: 0,
  commentCount: 0,
  hidden: false,
  createdAt: new Date(),
  author: { nickname: `${userId}${i}`, avatarPath: null },
})
const hang = (houseId: string, cards: TreeCard[], more: Partial<HouseCards> = {}) =>
  keptScreens().set(houseCardsKey({ groupId: 'g1', houseId }), { data: { cards, total: cards.length, mine: null, next: null, ...more }, at: Date.now() })
const many = (n: number) => Array.from({ length: n }, (_, i) => cardBy('x', i))

test('the tree holds up to eight cards and the list below shows them all, before the boxes open', () => {
  for (const [n, hung] of [[0, 0], [3, 3], [8, 8], [30, 8]]) {
    hang('f', many(n))
    const markup = html(<HouseView house={houseOf('gifting')} me="me" />)
    expect(markup.match(/class="hungcard"/g) ?? []).toHaveLength(hung)
    expect(markup.match(/class="mini"/g) ?? []).toHaveLength(n)
    expect(markup.includes('아직 걸린 카드가 없어요')).toBe(n === 0)
  }
})

test("a friend's house offers a new card each day, and today's once it hangs", () => {
  const offers = (createdAt: Date | null) => {
    hang('f', many(2), { mine: createdAt && { id: 'mine', createdAt } })
    return html(<HouseView house={houseOf('gifting')} me="me" />)
  }
  const now = new Date()
  const todayStart = new Date(now.getTime() + msUntilNextKstDay(now) - 24 * HOUR)
  for (const none of [null, new Date(todayStart.getTime() - 1000)]) {
    expect(offers(none)).toContain('href="/groups/g1/members/f/cards/new"')
    expect(offers(none)).not.toContain('오늘 건 카드')
  }
  expect(offers(todayStart)).toContain('오늘 건 카드')
  expect(offers(todayStart)).not.toContain('/cards/new')
})

test("today's card hidden by an admin is in no list, but still counts as today's", () => {
  hang('f', [], { mine: { id: 'mine', createdAt: new Date() } })
  const markup = html(<HouseView house={houseOf('gifting')} me="me" />)
  expect(markup).toContain('오늘 건 카드')
  expect(markup).toContain('아직 걸린 카드가 없어요')
})

test('no card is offered in my own house or before the service opens, and it is after the boxes open', () => {
  hang('f', [])
  hang('me', [])
  for (const house of [houseOf('gifting', { owner: me }), houseOf('gifting', { notOpen: true })])
    expect(html(<HouseView house={house} me="me" />)).not.toContain('/cards/new')
  expect(html(<HouseView house={houseOf('opened')} me="me" />)).toContain('/cards/new')
})

test('a long list tells how many cards there are in all and offers the rest', () => {
  hang('f', many(40), { total: 130, next: { at: '2026-12-01T00:00:00+00:00', id: 'c39' } })
  const markup = html(<HouseView house={houseOf('gifting')} me="me" />)
  expect(markup).toContain('130장')
  expect(markup).toContain('카드 더 보기')
})
