import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/auth'
import type { ReceivedGift } from '../features/gift/api'
import type { Group, Round, SentBox } from '../features/group/home'
import type { OpenData } from './OpenPage'

const fetchGroup = vi.fn<() => Promise<Group | null>>()
const fetchReceivedGifts = vi.fn<() => Promise<ReceivedGift[]>>()
const fetchSentBoxes = vi.fn<() => Promise<SentBox[]>>()

vi.mock('../features/group/home', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/group/home')>()),
  fetchGroup: () => fetchGroup(),
  fetchSentBoxes: () => fetchSentBoxes(),
}))

vi.mock('../features/gift/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/gift/api')>()),
  fetchReceivedGifts: () => fetchReceivedGifts(),
  giftFaceUrl: (path: string) => `https://example.test/gift-faces/${path}`,
}))

const { GiftContents, loadOpen, OpenView } = await import('./OpenPage')

const OPENED: Round = { id: 'r1', openAt: new Date('2020-12-25T12:25:00+09:00'), undelivered: [] }
const PREPARING: Round = { id: 'r2', openAt: new Date('2099-12-25T12:25:00+09:00'), undelivered: null }

const box = (id: string, over: Partial<ReceivedGift> = {}): ReceivedGift => ({
  id,
  round: OPENED,
  kind: 'designated',
  boxColor: 'red',
  ribbonColor: 'gold',
  stickers: [],
  face: null,
  openedAt: null,
  ...over,
})

const open = (over: Partial<OpenData> = {}): OpenData => ({
  group: { id: 'g1', name: '에코노베이션' },
  round: OPENED,
  gifts: [],
  undelivered: false,
  hasSent: false,
  ...over,
})

const AUTH: AuthState = {
  session: null,
  profile: { id: 'me', nickname: '루돌프', avatarPath: null },
  loading: false,
  error: false,
  refreshProfile: async () => {},
}

const html = (ui: React.ReactNode, entry = '/groups/g1/open') =>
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
  fetchGroup.mockReset()
  fetchReceivedGifts.mockReset().mockResolvedValue([])
  fetchSentBoxes.mockReset().mockResolvedValue([])
})

test('loadOpen reads the group first, since loading it runs the draw, and gives null to a non-member', async () => {
  const group: Group = { id: 'g1', name: '에코노베이션', inviteCode: 'c', allManito: false, members: [], round: { ...OPENED, undelivered: ['m1'] } }
  fetchGroup.mockImplementation(async () => {
    expect(fetchReceivedGifts).not.toHaveBeenCalled()
    return group
  })
  fetchReceivedGifts.mockResolvedValue([box('b1')])
  fetchSentBoxes.mockResolvedValue([
    { id: 'm1', kind: 'manito', recipientId: null },
    { id: 'd1', kind: 'designated', recipientId: 'u2' },
  ])
  expect(await loadOpen('g1', 'me')).toEqual(open({ round: group.round, gifts: [box('b1')], undelivered: true, hasSent: true }))
  fetchGroup.mockResolvedValue(null)
  expect(await loadOpen('unknown', 'me')).toBeNull()
})

test('an opened round shows its boxes under the group name, with no count', () => {
  const markup = html(<OpenView data={open({ gifts: [box('b1'), box('b2', { kind: 'manito' })] })} />)
  const shown = visibleText(markup)
  expect(shown).toContain('에코노베이션 · 받은 선물')
  expect(markup.match(/class="giftbtn /g)).toHaveLength(2)
  expect(shown).not.toMatch(/\d/)
  expect(markup).not.toContain('<dialog')
})

test('?box= opens the mobile sheet on that box', () => {
  const markup = html(<OpenView data={open({ gifts: [box('b1'), box('b2', { kind: 'manito' })] })} />, '/groups/g1/open?box=b2')
  expect(markup).toContain('<dialog')
  expect(markup).toContain('마니또 선물')
  expect(markup).toContain('상자를 여는 중이에요')
  expect(markup).not.toContain('선물 개봉하기')
})

test('?box= of an earlier round opens that round while the next one is still locked', () => {
  const data = open({ round: PREPARING, gifts: [box('old'), box('new', { round: PREPARING })] })
  const past = html(<OpenView data={data} />, '/groups/g1/open?box=old')
  expect(visibleText(past)).toContain('에코노베이션 · 지난 선물')
  expect(past.match(/class="giftbtn /g)).toHaveLength(1)
  const locked = html(<OpenView data={data} />)
  expect(visibleText(locked)).toContain('12/25 12:25에 열 수 있어요')
  expect(locked).toContain('aria-label="잠긴 선물"')
  expect(locked.match(/class="giftbtn /g)).toHaveLength(1)
})

test('without a date there is nothing to open yet', () =>
  expect(visibleText(html(<OpenView data={open({ round: null })} />))).toContain('아직 개봉일이 없어요'))

test('an opened round not drawn yet waits, and never says nothing came', () => {
  const markup = html(<OpenView data={open({ round: { ...OPENED, undelivered: null } })} />)
  expect(markup).toContain('선물을 나눠 드리고 있어요')
  expect(markup).not.toContain('도착한 선물이 없어요')
})

test('nothing received links to what I sent and to the group', () => {
  const markup = html(<OpenView data={open({ undelivered: true, hasSent: true })} />)
  const shown = visibleText(markup)
  expect(shown).toContain('내 마니또 선물은 받을 친구가 없어 전달되지 않았어요')
  expect(markup).toContain('href="/me"')
  expect(markup).toContain('href="/groups/g1"')
  expect(shown).toContain('친구 집 둘러보기')
})

test('GiftContents renders horizontal slide panels for letter, photo, music with prev/next buttons and omits slides when only one exists', () => {
  const full = html(
    <GiftContents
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
  const markup = html(<OpenView data={open({ gifts: [box('b1', { openedAt: '2026-12-25T03:30:00Z' })] })} />, '/groups/g1/open?box=does-not-exist')
  expect(markup).not.toContain('<dialog')
  expect(markup).not.toContain('상자를 여는 중이에요')
})
