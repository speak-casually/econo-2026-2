import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/auth'
import type { ReceivedGift } from '../features/gift/api'
import type { Draw, MyGroup, SentBox } from '../features/group/home'

const fetchAppConfig = vi.fn()
const fetchMyGroups = vi.fn<() => Promise<MyGroup[]>>()
const fetchReceivedGifts = vi.fn<() => Promise<ReceivedGift[]>>()
const fetchSentBoxes = vi.fn<() => Promise<SentBox[]>>()
const fetchDraws = vi.fn<() => Promise<Record<string, Draw>>>()

vi.mock('../lib/time', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/time')>()),
  fetchAppConfig: () => fetchAppConfig(),
}))

vi.mock('../features/group/home', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/group/home')>()),
  fetchMyGroups: () => fetchMyGroups(),
  fetchSentBoxes: () => fetchSentBoxes(),
  fetchDraws: () => fetchDraws(),
}))

vi.mock('../features/gift/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/gift/api')>()),
  fetchReceivedGifts: () => fetchReceivedGifts(),
  giftFaceUrl: (path: string) => `https://example.test/gift-faces/${path}`,
}))

const { GiftContents, loadOpen, OpenView } = await import('./OpenPage')

const PAST_OPEN_AT = new Date('2020-12-25T12:25:00+09:00')
const FUTURE_OPEN_AT = new Date('2099-12-25T12:25:00+09:00')

const box = (id: string, groupId: string, over: Partial<ReceivedGift> = {}): ReceivedGift => ({
  id,
  groupId,
  kind: 'designated',
  boxColor: 'red',
  ribbonColor: 'gold',
  stickers: [],
  face: null,
  openedAt: null,
  ...over,
})

const AUTH: AuthState = {
  session: null,
  profile: { id: 'me', nickname: '루돌프', avatarPath: null },
  loading: false,
  error: false,
  refreshProfile: async () => {},
}

const html = (ui: React.ReactNode, entry = '/open') =>
  renderToStaticMarkup(
    <AuthContext value={AUTH}>
      <MemoryRouter initialEntries={[entry]}>{ui}</MemoryRouter>
    </AuthContext>,
  )

const visibleText = (markup: string) =>
  markup
    .replace(/<span class="sr-only">[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

beforeEach(() => {
  fetchAppConfig.mockReset()
  fetchMyGroups.mockReset()
  fetchReceivedGifts.mockReset()
  fetchSentBoxes.mockReset()
  fetchDraws.mockReset()
  fetchAppConfig.mockResolvedValue({ openAt: PAST_OPEN_AT })
  fetchSentBoxes.mockResolvedValue([])
  fetchDraws.mockResolvedValue({})
})

test('multi-group loadOpen and OpenView show both groups with the non-empty group first and no gift count', async () => {
  fetchMyGroups.mockResolvedValue([
    { id: 'g1', name: '강성윤 컴ㄴ온', memberCount: 2 },
    { id: 'g2', name: '에코노베이션', memberCount: 5 },
  ])
  fetchReceivedGifts.mockResolvedValue([box('b1', 'g2'), box('b2', 'g2', { kind: 'manito' })])

  const data = await loadOpen('g1', 'me')
  expect(data).not.toBeNull()
  expect(data!.groups.map((g) => g.id)).toEqual(['g2', 'g1'])

  const markup = html(<OpenView data={data!} />, '/groups/g1/open')
  const shown = visibleText(markup)

  expect(shown).not.toContain('메리 크리스마스')
  expect(shown).not.toContain('공개 트리 보러 가기')
  expect(shown).toContain('에코노베이션')
  expect(shown).toContain('강성윤 컴ㄴ온')
  expect(markup.indexOf('aria-label="에코노베이션"')).toBeLessThan(markup.indexOf('aria-label="강성윤 컴ㄴ온"'))
  expect(markup.match(/class="giftbtn /g)).toHaveLength(2)
  expect(shown).not.toMatch(/\d/)
})

test('multi-group OpenView renders each group boxes cleanly on narrow viewports without inline open buttons', () => {
  const data = {
    openAt: PAST_OPEN_AT,
    hasSent: false,
    groups: [
      { id: 'g1', name: '동아리', boxes: [box('b1', 'g1'), box('b2', 'g1')], undelivered: false },
      { id: 'g2', name: '가족', boxes: [box('b3', 'g2', { kind: 'manito' })], undelivered: false },
    ],
  }
  const markup = html(<OpenView data={data} />)
  const sections = markup.match(/<section[^>]*class="panel opengroup"[^>]*>[\s\S]*?<\/section>/g) ?? []
  expect(sections).toHaveLength(2)
  const [first, second] = sections
  expect(first).toContain('aria-label="동아리"')
  expect(first?.match(/class="giftbtn /g)).toHaveLength(2)
  expect(first).not.toContain('선물 개봉하기')
  expect(second).toContain('aria-label="가족"')
  expect(second?.match(/class="giftbtn /g)).toHaveLength(1)
  expect(markup).not.toContain('<dialog')
  expect(visibleText(markup)).not.toMatch(/\d/)
})

test('multi-group OpenView with ?box= targets a box in the second group and opens the mobile sheet', () => {
  const data = {
    openAt: PAST_OPEN_AT,
    hasSent: false,
    groups: [
      { id: 'g1', name: '동아리', boxes: [box('b1', 'g1')], undelivered: false },
      { id: 'g2', name: '가족', boxes: [box('b2', 'g2', { kind: 'manito' })], undelivered: false },
    ],
  }
  const markup = html(<OpenView data={data} />, '/groups/g2/open?box=b2')
  const sections = markup.match(/<section[^>]*class="panel opengroup"[^>]*>[\s\S]*?<\/section>/g) ?? []
  expect(sections[0]).toContain('aria-pressed="false"')
  expect(sections[1]).toContain('aria-pressed="true"')
  expect(markup).toContain('<dialog')
  expect(markup).toContain('class="sheet"')
  expect(markup).toContain('마니또 선물')
  expect(markup).toContain('상자를 여는 중이에요')
  expect(markup).not.toContain('선물 개봉하기')
})

test('single-group OpenView keeps the group name heading', () => {
  const data = {
    openAt: PAST_OPEN_AT,
    hasSent: false,
    groups: [{ id: 'g1', name: '에코노베이션', boxes: [box('b1', 'g1')], undelivered: false }],
  }
  const shown = visibleText(html(<OpenView data={data} />, '/groups/g1/open'))
  expect(shown).toContain('에코노베이션 · 받은 선물')
})

test('multi-group Locked view before openAt renders each group locked boxes separately', () => {
  const data = {
    openAt: FUTURE_OPEN_AT,
    hasSent: false,
    groups: [
      { id: 'g1', name: '에코노베이션', boxes: [box('b1', 'g1')], undelivered: false },
      { id: 'g2', name: '강성윤 컴ㄴ온', boxes: [], undelivered: true },
    ],
  }
  const markup = html(<OpenView data={data} />)
  const sections = markup.match(/<section[^>]*class="panel opengroup"[^>]*>[\s\S]*?<\/section>/g) ?? []
  expect(sections).toHaveLength(2)
  expect(sections[0]).toContain('aria-label="에코노베이션"')
  expect(sections[0]).toContain('aria-label="잠긴 선물"')
  expect(sections[1]).toContain('aria-label="강성윤 컴ㄴ온"')
  expect(sections[1]).toContain('전달되지 않았어요')
  expect(sections[1]).toContain('아직 도착한 선물이 없어요')
})

test('multi-group NothingReceived view omits the joined group subtitle and links sent gifts to /me in one button', () => {
  const data = {
    openAt: PAST_OPEN_AT,
    groups: [
      { id: 'g1', name: '강성윤 컴ㄴ온', boxes: [], undelivered: true },
      { id: 'g2', name: '에코노베이션', boxes: [], undelivered: false },
    ],
    hasSent: true,
  }
  const markup = html(<OpenView data={data} />)
  const shown = visibleText(markup)
  expect(shown).not.toContain('강성윤 컴ㄴ온 · 에코노베이션')
  expect(shown).toContain('강성윤 컴ㄴ온 · 내 마니또 선물은 받을 친구가 없어 전달되지 않았어요')
  expect(markup).toContain('href="/me"')
  expect(shown).toContain('내가 보낸 선물 보기')
  expect(shown).toContain('공개 트리 보러 가기')
})

test('loadOpen returns null for a group the user does not belong to, and returns all groups when groupId is omitted', async () => {
  fetchMyGroups.mockResolvedValue([
    { id: 'g1', name: '동아리', memberCount: 3 },
    { id: 'g2', name: '가족', memberCount: 2 },
  ])
  fetchReceivedGifts.mockResolvedValue([box('b1', 'g2')])
  fetchSentBoxes.mockResolvedValue([
    { id: 'm1', groupId: 'g1', kind: 'manito', recipientId: null },
    { id: 'd1', groupId: 'g2', kind: 'designated', recipientId: 'u2' },
  ])
  fetchDraws.mockResolvedValue({ g1: { undeliveredBoxIds: ['m1'] } })

  expect(await loadOpen('unknown', 'me')).toBeNull()

  const all = await loadOpen(undefined, 'me')
  expect(all).toEqual({
    openAt: PAST_OPEN_AT,
    groups: [
      { id: 'g2', name: '가족', boxes: [box('b1', 'g2')], undelivered: false },
      { id: 'g1', name: '동아리', boxes: [], undelivered: true },
    ],
    hasSent: true,
  })
})

test('GiftContents renders horizontal slide panels for letter, photo, music with prev/next buttons and omits slides when only one exists', () => {
  const full = html(
    <GiftContents
      groupName="에코노베이션"
      gift={{
        boxId: 'b1',
        kind: 'designated',
        openedAt: '2026-12-25T03:30:00Z',
        sender: { nickname: '서준', avatarPath: null },
        letter: '메리 크리스마스',
        photoPaths: ['a.jpg'],
        youtubeId: 'E8gmARGvPlI',
      }}
    />,
  )
  expect(full).toContain('role="tablist"')
  expect(full).toContain('class="giftslides"')
  expect(full).toContain('aria-label="이전 카테고리"')
  expect(full).toContain('aria-label="다음 카테고리"')
  expect(full).toContain('>편지</button>')
  expect(full).toContain('>사진</button>')
  expect(full).toContain('>음악</button>')
  expect(full).toContain('메리 크리스마스')
  expect(full).toContain('aria-label="편지" aria-hidden="false"')
  expect(full).not.toContain('aria-label="편지" aria-hidden="false" inert')
  expect(full).toContain('aria-label="사진" aria-hidden="true" inert')
  expect(full).toContain('aria-label="음악" aria-hidden="true" inert')

  const onlyLetter = html(
    <GiftContents
      gift={{
        boxId: 'b2',
        kind: 'manito',
        openedAt: '2026-12-25T03:30:00Z',
        sender: { nickname: '민지', avatarPath: null },
        letter: '편지만 있어요',
        photoPaths: [],
        youtubeId: null,
      }}
    />,
  )
  expect(onlyLetter).not.toContain('role="tablist"')
  expect(onlyLetter).not.toContain('class="giftslides"')
  expect(onlyLetter).toContain('편지만 있어요')
})

test('unmatched ?box= on narrow viewports does not auto-open the mobile sheet or open boxes[0]', () => {
  const data = {
    openAt: PAST_OPEN_AT,
    hasSent: false,
    groups: [
      { id: 'g1', name: '동아리', boxes: [box('b1', 'g1', { openedAt: '2026-12-25T03:30:00Z' })], undelivered: false },
    ],
  }
  const markup = html(<OpenView data={data} />, '/open?box=does-not-exist')
  expect(markup).not.toContain('<dialog')
  expect(markup).not.toContain('상자를 여는 중이에요')
})
