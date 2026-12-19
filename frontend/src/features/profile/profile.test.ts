import { beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { profileSaveFailure, removeAvatar, updateProfile, validateNickname } from './profile'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), storage: { from: vi.fn() } } }))

const usedBy = vi.fn()
const remove = vi.fn()
beforeEach(() => {
  vi.mocked(supabase.from).mockClear()
  usedBy.mockReset()
  remove.mockReset().mockResolvedValue({ error: null })
  vi.mocked(supabase.from).mockReturnValue({ select: () => ({ eq: () => ({ limit: usedBy }) }) } as never)
  vi.mocked(supabase.storage.from).mockReturnValue({ remove } as never)
})

test('removeAvatar keeps a photo that a saved profile already points to', async () => {
  usedBy.mockResolvedValueOnce({ data: [{ id: 'u1' }], error: null })
  await removeAvatar('u1/a.jpg')
  expect(remove).not.toHaveBeenCalled()
})

test('removeAvatar keeps the photo when it cannot tell whether a profile uses it', async () => {
  usedBy.mockResolvedValueOnce({ data: null, error: { message: 'offline' } })
  await removeAvatar('u1/a.jpg')
  expect(remove).not.toHaveBeenCalled()
})

test('removeAvatar deletes a photo no profile uses', async () => {
  usedBy.mockResolvedValueOnce({ data: [], error: null })
  await removeAvatar('u1/a.jpg')
  expect(remove).toHaveBeenCalledWith(['u1/a.jpg'])
})

test.each([
  ['', 'empty'],
  ['   ', 'empty'],
  ['눈사람조아', null],
  ['가'.repeat(12), null],
  [`  ${'가'.repeat(12)} `, null],
  ['가'.repeat(13), 'too_long'],
  ['🎄'.repeat(12), null],
  ['🎄'.repeat(13), 'too_long'],
])('validateNickname(%j) = %s', (raw, problem) => expect(validateNickname(raw)).toBe(problem))

test('a nickname change the deadline trigger refused is told apart from other failures', () => {
  expect(profileSaveFailure({ code: 'P0001', message: 'deadline_passed' })).toBe('deadline_passed')
  expect(profileSaveFailure({ code: 'XX000', message: 'deadline_passed' })).toBe('failed')
  expect(profileSaveFailure(new Error('boom'))).toBe('failed')
})

test('the reserved nickname is told apart so the user is not asked to retry', () => {
  expect(profileSaveFailure({ code: 'P0001', message: 'nickname_reserved' })).toBe('nickname_reserved')
})

test('a save refused before the service opens is told apart from a retryable failure', () => {
  expect(profileSaveFailure({ code: 'P0001', message: 'service_not_open' })).toBe('service_not_open')
})

test('updateProfile sends nothing when nothing changed, so it cannot undo an edit from another device', async () => {
  await updateProfile('u1', {})
  expect(supabase.from).not.toHaveBeenCalled()
})
