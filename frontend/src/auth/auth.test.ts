import type { Session } from '@supabase/supabase-js'
import { beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import { authErrorFrom, postLoginPath, saveKakaoToken } from './auth'

vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: vi.fn() } } }))
const invoke = vi.mocked(supabase.functions.invoke)

const session = (provider: string, provider_refresh_token?: string) =>
  ({ provider_refresh_token, user: { app_metadata: { provider } } }) as Session

beforeEach(() => {
  invoke.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

test('kakao login sends the refresh token and reports talk_message consent', async () => {
  invoke.mockResolvedValue({ data: { ok: true, talk_message: false }, error: null } as never)
  await expect(saveKakaoToken(session('kakao', 'rt-1'))).resolves.toBe(false)
  expect(invoke).toHaveBeenCalledWith('save-kakao-token', { body: { refresh_token: 'rt-1' } })
})

test('a failed save leaves consent unknown without throwing', async () => {
  invoke.mockResolvedValue({ data: null, error: new Error('502 kakao_refresh_failed') } as never)
  await expect(saveKakaoToken(session('kakao', 'rt-1'))).resolves.toBeNull()
})

test('email login does not call the function', async () => {
  await expect(saveKakaoToken(session('email', 'rt-1'))).resolves.toBeNull()
  expect(invoke).not.toHaveBeenCalled()
})

test('a callback error in the query string is a failed login', () => {
  expect(authErrorFrom({ search: '?error=access_denied&error_description=User%20denied', hash: '' })).toBe(true)
})

test('a callback error in the hash is a failed login', () => {
  expect(authErrorFrom({ search: '', hash: '#error=server_error&error_description=x' })).toBe(true)
})

test('a normal callback is not an error', () => {
  expect(authErrorFrom({ search: '?code=abc', hash: '' })).toBe(false)
  expect(authErrorFrom({ search: '', hash: '#access_token=t&refresh_token=r' })).toBe(false)
})

test('a user without a profile keeps the destination through profile setup', () => {
  expect(postLoginPath(null, '/g/abc?join=1')).toBe('/profile/setup?returnTo=%2Fg%2Fabc%3Fjoin%3D1')
  expect(postLoginPath(null, '/')).toBe('/profile/setup')
})
