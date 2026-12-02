import type { Session } from '@supabase/supabase-js'
import { expect, test, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import { authView, loadProfile } from './auth'

vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))

const maybeSingle = vi.fn()
vi.mocked(supabase.from).mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle }) }) } as never)
const session = { user: { id: 'u1' } } as Session

test('a failed profile fetch stops loading and reports an error, and a retry recovers', async () => {
  maybeSingle.mockResolvedValueOnce({ data: null, error: new Error('network') })
  expect(authView(session, await loadProfile('u1'))).toMatchObject({ loading: false, error: true, profile: null })

  maybeSingle.mockResolvedValueOnce({ data: { id: 'u1', nickname: '루돌프', avatar_path: null }, error: null })
  expect(authView(session, await loadProfile('u1'))).toMatchObject({
    loading: false,
    error: false,
    profile: { id: 'u1', nickname: '루돌프', avatarPath: null },
  })
})

test('a profile load for another user still counts as loading', () => {
  expect(authView(session, { userId: 'u2', status: 'error' })).toMatchObject({ loading: true, error: false })
})

test('no session is settled with nothing to load', () => {
  expect(authView(null, null)).toMatchObject({ session: null, loading: false, error: false })
  expect(authView(undefined, null)).toMatchObject({ loading: true })
})
