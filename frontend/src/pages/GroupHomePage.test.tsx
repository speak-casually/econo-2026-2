import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { NotifySheetContext } from '../features/notify/notify'
import { googleCalendarUrl } from '../features/notify/calendar'
import { giftHex } from '../features/gift/gift'
import type { Phase } from '../lib/time'
import { GroupHomeView, HouseView, type GroupHome } from './GroupHomePage'

// The calendar button shows before the open and builds its links from location.origin, which SSR lacks.
beforeEach(() => vi.stubGlobal('location', { origin: 'https://gift.example' }))
afterEach(() => vi.unstubAllGlobals())

const me = { userId: 'me', nickname: '루돌프', avatarPath: null }
const friend = { userId: 'f', nickname: '산타', avatarPath: null }

const HOUR = 60 * 60 * 1000
// The views read the phase off the clock, so each phase is a deadline and an open time around now.
const at = (phase: Phase) => {
  const now = Date.now()
  const deadlineAt = new Date(now + (phase === 'gifting' ? HOUR : -HOUR))
  return { deadlineAt, openAt: new Date(phase === 'opened' ? now - 1 : now + HOUR) }
}

const home = (over: Partial<GroupHome['group']> = {}, phase: Phase = 'gifting'): GroupHome => ({
  group: { id: 'g1', name: '우리 동아리', inviteCode: 'ab12cd34', allManito: false, members: [me], ...over },
  myGroups: [{ id: 'g1', name: '우리 동아리' }],
  myManitoBoxId: null,
  boxes: {},
  sentTo: [],
  draw: null,
  notOpen: false,
  ...at(phase),
  notifyFallback: null,
})

const html = (ui: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>)
const calendarButtons = (ui: React.ReactNode) => html(ui).split('📅 캘린더에 추가').length - 1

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

test('alone after the deadline, the copy drops the invite and the chip shows open_at in KST', () => {
  const shown = text(
    <GroupHomeView home={{ ...home({}, 'waiting'), openAt: new Date('2099-12-25T12:25:00+09:00') }} me="me" />,
  )
  expect(shown).toContain('아무도 참여하지 않아 주고받은 선물이 없어요')
  expect(shown).not.toContain('초대')
  expect(shown).toContain('12/25 12:25 개봉')
})

test('after the deadline the gift and invite buttons are gone', () => {
  const shown = text(<GroupHomeView home={home({ members: [me, friend] }, 'waiting')} me="me" />)
  expect(shown).not.toContain('마니또 선물')
  expect(shown).not.toContain('초대하기')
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
    group: home({ members: [me, friend] }).group,
    owner: friend,
    boxes: [look('a', 'green', 'silver'), look('b', 'navy', 'white'), look('c', 'red', 'gold'), look('d', 'pink', 'gold')],
    sentBoxId: null,
    notOpen: false,
    // Fixed times with no 4 in them: the lock copy shows the deadline, and a clock time like 18:42 would match.
    deadlineAt: new Date('2099-12-20T12:00:00+09:00'),
    openAt: new Date('2099-12-25T12:25:00+09:00'),
  }
  const markup = renderToStaticMarkup(
    <MemoryRouter>
      <HouseView house={house} me="me" />
    </MemoryRouter>,
  )
  expect(text(<HouseView house={house} me="me" />)).toContain('산타님의 트리 아래')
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
  group: home({ members: [me, friend] }).group,
  owner: friend,
  boxes: [],
  sentBoxId: null,
  notOpen: false,
  ...at(phase),
  ...over,
})

test("a friend's house offers a gift and a profile report before the deadline, and only the report after it", () => {
  const before = text(<HouseView house={houseOf('gifting')} me="me" />)
  expect(before).toContain('선물 상자 만들기')
  expect(before).toContain('프로필 신고')
  expect(before).toContain('까지 잠겨 있어요')
  const after = text(<HouseView house={houseOf('waiting')} me="me" />)
  expect(after).not.toContain('선물 상자 만들기')
  expect(after).toContain('선물 놓기가 마감됐어요')
  expect(after).toContain('프로필 신고')
  expect(text(<HouseView house={houseOf('opened')} me="me" />)).not.toContain('잠겨 있어요')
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
  expect(shown).toContain('내 트리 아래')
  expect(shown).not.toContain('선물 상자 만들기')
  expect(shown).not.toContain('프로필 신고')
})

test('the map draws at most two boxes at a house and marks the house I gave to, with no number of gifts', () => {
  const look = (id: string) => ({ id, boxColor: 'pink', ribbonColor: 'silver', stickers: [], face: null, openedAt: null })
  const empty = { ...home({ members: [me, friend] }), sentTo: ['f'] }
  const h = { ...empty, boxes: { f: [look('a'), look('b'), look('c')] } }
  const markup = html(<GroupHomeView home={h} me="me" />)
  expect(markup.split(`fill="${giftHex('box', 'pink')}"`).length - 1).toBe(2 * 2)
  expect(markup).toContain('산타의 집, 내가 선물을 놓은 집')
  // The words on the screen are the same with three boxes as with none.
  expect(text(<GroupHomeView home={h} me="me" />)).toBe(text(<GroupHomeView home={empty} me="me" />))
})

test('the group switcher shows only with a second group, and marks the current one', () => {
  expect(html(<GroupHomeView home={home()} me="me" />)).not.toContain('내 그룹 전환')
  const two = { ...home(), myGroups: [{ id: 'g1', name: '우리 동아리' }, { id: 'g2', name: '단짝들' }] }
  const markup = html(<GroupHomeView home={two} me="me" />)
  expect(markup).toContain('aria-pressed="true">우리 동아리')
  expect(markup).toContain('aria-pressed="false">단짝들')
})

test('after the open the home offers 선물 열기 and drops the deadline note', () => {
  const shown = text(<GroupHomeView home={home({ members: [me, friend] }, 'opened')} me="me" />)
  expect(shown).toContain('선물 열기')
  expect(shown).not.toContain('마감됐어요')
  expect(text(<GroupHomeView home={home({ members: [me, friend] }, 'waiting')} me="me" />)).toContain('선물 놓기가 마감됐어요')
})

test('an undelivered manito box shows the notice once the draw ran', () => {
  const h = { ...home({ members: [me, friend] }, 'waiting'), myManitoBoxId: 'm1', draw: { undeliveredBoxIds: ['m1'] } }
  expect(text(<GroupHomeView home={h} me="me" />)).toContain('받을 사람이 없어 전달되지 않았어요')
  expect(text(<GroupHomeView home={{ ...h, draw: null }} me="me" />)).not.toContain('전달되지 않았어요')
})

test('with nowhere to send the 12/25 notice, the banner offers the calendar and the notify sheet', () => {
  // openAt here is not ICS_OPEN_AT, so the calendar link is a data: file built for location.origin.
  const sheet = { open: async () => true, closes: 0 }
  const shown = text(
    <NotifySheetContext value={sheet}>
      <GroupHomeView home={{ ...home(), notifyFallback: 'banner' }} me="me" />
    </NotifySheetContext>,
  )
  expect(shown).toContain('캘린더에 추가')
  expect(shown).toContain('알림 받을 곳 정하기')
  expect(
    calendarButtons(
      <NotifySheetContext value={sheet}>
        <GroupHomeView home={{ ...home(), notifyFallback: 'banner' }} me="me" />
      </NotifySheetContext>,
    ),
  ).toBe(1)
})

test('with a ready channel, the calendar button still shows before the open', () => {
  const shown = text(<GroupHomeView home={home()} me="me" />)
  expect(shown).toContain('캘린더에 추가')
  expect(shown).not.toContain('알림 받을 곳 정하기')
  expect(calendarButtons(<GroupHomeView home={home()} me="me" />)).toBe(1)
  expect(text(<GroupHomeView home={home({}, 'opened')} me="me" />)).not.toContain('캘린더에 추가')
})

test('the Google Calendar link uses the open time the button was given', () => {
  // home()'s openAt is an hour from now, not ICS_OPEN_AT, so a link fixed to ICS_OPEN_AT would not match.
  const h = home()
  const href = googleCalendarUrl('https://gift.example', h.openAt).replace(/&/g, '&amp;')
  expect(html(<GroupHomeView home={h} me="me" />)).toContain(`href="${href}"`)
})
