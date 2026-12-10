import { expect, test, vi } from 'vitest'
import { loadGroupHome } from './GroupHomePage'

const openAt = new Date('2026-12-25T12:25:00+09:00')
const group = { id: 'g1', name: '우리 동아리', inviteCode: 'ab12cd34', allManito: false, members: [] }

vi.mock('../lib/time', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/time')>()),
  fetchAppConfig: async () => ({ deadlineAt: new Date('2026-12-21T00:00:00+09:00'), openAt }),
}))
vi.mock('../features/group/home', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/group/home')>()),
  fetchGroup: async () => group,
  fetchMyGroups: async () => [],
  fetchSentBoxes: async () => [],
  fetchDraw: async () => null,
  fetchGroupBoxes: async () => [{ id: 'b1' }],
}))
vi.mock('../features/group/houseTree', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/group/houseTree')>()),
  fetchGroupTrees: async () => {
    throw new Error('table missing')
  },
}))
vi.mock('../features/notify/notify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/notify/notify')>()),
  fetchNotifyFallback: async () => {
    throw new Error('network down')
  },
}))

test('a failed notify channel load still loads the group, with no banner so the calendar button shows', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const home = await loadGroupHome('g1', 'me')
  expect(home?.group).toEqual(group)
  expect(home?.notifyFallback).toBeNull()
})

test('a failed tree load becomes empty trees and the boxes still load', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const home = await loadGroupHome('g1', 'me')
  expect(home?.boxes).toEqual([{ id: 'b1' }])
  expect(home?.trees.size).toBe(0)
})
