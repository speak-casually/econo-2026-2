import { expect, test, vi } from 'vitest'
import { loadGroupHome } from './GroupHomePage'

const openAt = new Date('2026-12-25T12:25:00+09:00')
const group = { id: 'g1', name: '우리 동아리', inviteCode: 'ab12cd34', allManito: false, members: [] }

vi.mock('../lib/time', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/time')>()),
  fetchAppConfig: async () => ({
    serviceOpenAt: new Date('2099-12-21T00:00:00+09:00'),
    deadlineAt: new Date('2099-12-24T23:59:00+09:00'),
    openAt,
  }),
}))
vi.mock('../features/group/home', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/group/home')>()),
  fetchGroup: async () => group,
  fetchMyGroups: async () => [],
  fetchSentBoxes: async () => [],
  fetchGroupBoxes: async () => ({}),
  fetchDraw: async () => null,
}))
vi.mock('../features/notify/notify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/notify/notify')>()),
  fetchNotifyFallback: async () => {
    throw new Error('network down')
  },
}))

test('a failed notify channel load still loads the group, with no banner but the one on screen', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const home = await loadGroupHome('g1', 'me', false)
  expect(home?.group).toEqual(group)
  expect(home?.notifyFallback).toBeNull()
  expect((await loadGroupHome('g1', 'me', false, { ...home!, notifyFallback: 'banner' }))?.notifyFallback).toBe('banner')
})

test('before service_open_at the group home holds gifts back for a member but not for an admin', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect((await loadGroupHome('g1', 'me', false))?.notOpen).toBe(true)
  expect((await loadGroupHome('g1', 'me', true))?.notOpen).toBe(false)
})
