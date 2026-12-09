import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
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

const house = (owner: typeof me, sentBoxId: string | null = null, phase: Phase = 'gifting') => ({
  group: home({ members: [me, friend] }).group,
  owner,
  tree: { star: 'star-gold', ornaments: [{ id: 'bell', x: 0.5, y: 0.5 }] },
  sentBoxId,
  ...at(phase),
})

test('my house shows my tree and 트리 꾸미기, and no boxes', () => {
  const markup = html(<HouseView house={house(me)} me="me" />)
  expect(text(<HouseView house={house(me)} me="me" />)).toContain('내 집')
  expect(markup).toMatch(/<button[^>]*>트리 꾸미기<\/button>/)
  expect(markup).toContain('fill-tree')
  expect(markup).not.toContain('트리 아래 놓인 선물 상자들')
  expect(markup).not.toContain('선물 상자 만들기')
})

test('a tree that failed to load shows a reload line and no 트리 꾸미기, so an empty tree is never saved over it', () => {
  const failed = { ...house(me), tree: null }
  const shown = text(<HouseView house={failed} me="me" />)
  expect(shown).toContain('트리를 불러오지 못했어요')
  expect(shown).not.toContain('트리 꾸미기')
})

test('after the open my house shows the tree and the lock line, with no 트리 꾸미기', () => {
  const shown = text(<HouseView house={house(me, null, 'opened')} me="me" />)
  expect(html(<HouseView house={house(me, null, 'opened')} me="me" />)).toContain('fill-tree')
  expect(shown).toContain('개봉 시각이 지나 트리를 더 꾸밀 수 없어요')
  expect(shown).not.toContain('트리 꾸미기')
})

test('a friend’s house shows their tree and a link to make a box, or to edit the one I sent', () => {
  const unsent = html(<HouseView house={house(friend)} me="me" />)
  expect(text(<HouseView house={house(friend)} me="me" />)).toContain('산타님의 집')
  expect(unsent).toContain('fill-tree')
  expect(unsent).toContain('href="/groups/g1/gifts/new?to=f"')
  expect(unsent).toContain('선물 상자 만들기')
  expect(unsent).not.toContain('트리 꾸미기')
  const sent = html(<HouseView house={house(friend, 'b1')} me="me" />)
  expect(sent).toContain('href="/groups/g1/gifts/b1/edit?to=f"')
  expect(sent).toContain('이미 선물을 놓았어요 · 수정하기')
  expect(html(<HouseView house={house(friend, null, 'waiting')} me="me" />)).not.toContain('선물 상자 만들기')
})

test('with a friend the home shows the plaza, keeping the member list and manito buttons', () => {
  const shown = html(<GroupHomeView home={home({ members: [me, friend] })} me="me" />)
  expect(shown).toContain('aria-label="트리 아래 쌓인 선물 상자들"')
  expect(shown).toContain('목록 보기')
  expect(shown).toContain('마니또 선물')
})
