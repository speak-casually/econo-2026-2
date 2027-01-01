import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { NotifySheetContext } from '../features/notify/notify'
import { GroupHomeView, type GroupHome } from './GroupHomePage'

vi.mock('../lib/toss', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/toss')>()), TOSS: true }))

const me = { userId: 'me', nickname: '루돌프', avatarPath: null }
const shown = (openAt: Date | null, notifyFallback: GroupHome['notifyFallback'] = 'banner') => {
  const round = openAt && { id: 'r1', openAt, undelivered: null }
  const home: GroupHome = {
    group: { id: 'g1', name: '우리 동아리', inviteCode: 'ab12cd34', allManito: false, members: [me], round },
    leader: me,
    myGroups: [],
    myManitoBoxId: null,
    boxes: {},
    sentTo: [],
    notOpen: false,
    notifyFallback,
  }
  return renderToStaticMarkup(
    <MemoryRouter>
      <NotifySheetContext value={{ open: async () => true, closes: 0, checkedFor: null }}>
        <GroupHomeView me="me" home={home} />
      </NotifySheetContext>
    </MemoryRouter>,
  )
}

test('Toss offers its push only while a round waits to open, and never asks for a contact', () => {
  const soon = new Date(Date.now() + 3_600_000)
  expect(shown(soon)).toContain('선물이 열리면 알려드릴까요?')
  expect(shown(soon)).not.toContain('연락처')
  expect(shown(soon, null)).not.toContain('알려드릴까요')
  expect(shown(null)).not.toContain('알려드릴까요')
  expect(shown(new Date(Date.now() - 1000))).not.toContain('알려드릴까요')
})
