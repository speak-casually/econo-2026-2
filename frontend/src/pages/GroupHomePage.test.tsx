import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEFAULT_SIZE } from '../features/gift/boxShape'
import { NotifySheetContext } from '../features/notify/notify'
import { googleCalendarUrl } from '../features/notify/calendar'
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
  draw: null,
  ...at(phase),
  notifyFallback: null,
  boxes: [],
  trees: new Map(),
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
  const look = (id: string, boxColor: string, ribbonColor: string) => ({
    id,
    boxColor,
    ribbonColor,
    stickers: [],
    size: DEFAULT_SIZE,
    faces: {},
    spot: null,
    openedAt: null,
  })
  const house = {
    group: home({ members: [me, friend] }).group,
    owner: friend,
    boxes: [look('a', 'green', 'silver'), look('b', 'navy', 'white'), look('c', 'red', 'gold'), look('d', 'pink', 'gold')],
    sentBoxId: null,
    // Fixed times with no 4 in them: the lock copy shows the deadline, and a clock time like 18:42 would match.
    deadlineAt: new Date('2099-12-20T12:00:00+09:00'),
    openAt: new Date('2099-12-25T12:25:00+09:00'),
  }
  const markup = renderToStaticMarkup(
    <MemoryRouter>
      <HouseView house={house} me="me" />
    </MemoryRouter>,
  )
  expect(text(<HouseView house={house} me="me" />)).toContain('산타님의 집')
  for (const swatch of ['bg-gift-green', 'bg-gift-silver', 'bg-gift-navy', 'bg-gift-white', 'bg-gift-pink']) {
    expect(markup).toContain(swatch)
  }
  expect(text(<HouseView house={house} me="me" />)).not.toMatch(/4/)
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

test('a box stands on the floor at the spot its sender picked, and one with no spot still gets a place', () => {
  const look = (id: string, spot: { x: number; y: number } | null) => ({
    id,
    boxColor: 'red',
    ribbonColor: 'gold',
    stickers: [],
    size: DEFAULT_SIZE,
    faces: {},
    spot,
    openedAt: null,
  })
  const house = {
    group: home({ members: [me, friend] }).group,
    owner: friend,
    boxes: [look('a', { x: 0.62, y: 0.8 }), look('b', null)],
    sentBoxId: null,
    deadlineAt: new Date('2099-12-20T12:00:00+09:00'),
    openAt: new Date('2099-12-25T12:25:00+09:00'),
  }
  const markup = html(<HouseView house={house} me="me" />)
  expect(markup).toContain('left:62%;top:80%')
  const places = [...markup.matchAll(/left:([\d.]+)%;top:([\d.]+)%;z-index/g)]
  expect(places).toHaveLength(2)
  expect(places[0][0]).not.toEqual(places[1][0])
  expect(markup).toContain('aria-label="트리 아래 놓인 선물 상자들"')
})

test('a house with no boxes shows the empty line and no picture label', () => {
  const house = {
    group: home({ members: [me, friend] }).group,
    owner: friend,
    boxes: [],
    sentBoxId: null,
    deadlineAt: new Date('2099-12-20T12:00:00+09:00'),
    openAt: new Date('2099-12-25T12:25:00+09:00'),
  }
  expect(html(<HouseView house={house} me="me" />)).not.toContain('트리 아래 놓인 선물 상자들')
  expect(text(<HouseView house={house} me="me" />)).toContain('아직 놓인 선물이 없어요')
})

test('with a friend the home shows the plaza, keeping the member list and manito buttons', () => {
  const shown = html(<GroupHomeView home={home({ members: [me, friend] })} me="me" />)
  expect(shown).toContain('aria-label="트리 아래 쌓인 선물 상자들"')
  expect(shown).toContain('목록 보기')
  expect(shown).toContain('마니또 선물')
})
