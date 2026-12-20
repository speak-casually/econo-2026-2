import type { Session } from '@supabase/supabase-js'
import { beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import {
  authErrorFrom,
  contactSetupPath,
  forgetKakaoToken,
  keepProfile,
  keptProfile,
  postLoginPath,
  profileSetupPath,
  refreshedLoad,
  saveKakaoToken,
  type ProfileLoad,
} from './auth'

vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: vi.fn() } } }))
const invoke = vi.mocked(supabase.functions.invoke)

const session = (provider: string, provider_refresh_token?: string) =>
  ({ provider_refresh_token, user: { app_metadata: { provider } } }) as Session

beforeEach(() => {
  invoke.mockReset()
  vi.stubGlobal('location', { origin: 'https://app.test' })
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

test('kakao login sends the refresh token', async () => {
  invoke.mockResolvedValue({ data: { ok: true, talk_message: false }, error: null } as never)
  await saveKakaoToken(session('kakao', 'rt-1'))
  expect(invoke).toHaveBeenCalledWith('save-kakao-token', { body: { refresh_token: 'rt-1' } })
})

test('a restored session does not resend a token already saved', async () => {
  invoke.mockResolvedValue({ data: { ok: true, talk_message: true }, error: null } as never)
  await saveKakaoToken(session('kakao', 'rt-1'))
  await saveKakaoToken(session('kakao', 'rt-1'))
  expect(invoke).toHaveBeenCalledTimes(1)
})

test('after sign-out the same token is sent again', async () => {
  invoke.mockResolvedValue({ data: { ok: true, talk_message: true }, error: null } as never)
  await saveKakaoToken(session('kakao', 'rt-1'))
  forgetKakaoToken()
  await saveKakaoToken(session('kakao', 'rt-1'))
  expect(invoke).toHaveBeenCalledTimes(2)
})

test('a failed save does not throw and is sent again next time', async () => {
  invoke.mockResolvedValue({ data: null, error: new Error('502 kakao_refresh_failed') } as never)
  await saveKakaoToken(session('kakao', 'rt-1'))
  await saveKakaoToken(session('kakao', 'rt-1'))
  expect(invoke).toHaveBeenCalledTimes(2)
})

test('email login does not call the function', async () => {
  await saveKakaoToken(session('email', 'rt-1'))
  expect(invoke).not.toHaveBeenCalled()
})

test('a user without a profile keeps the destination through profile and contact setup', () => {
  expect(contactSetupPath('/g/abc?join=1')).toBe('/contact/setup?returnTo=%2Fg%2Fabc%3Fjoin%3D1')
  expect(contactSetupPath('/')).toBe('/contact/setup')
  expect(contactSetupPath(null)).toBe('/contact/setup')
  expect(profileSetupPath('/g/abc?join=1')).toBe('/profile/setup?returnTo=%2Fg%2Fabc%3Fjoin%3D1')
  expect(profileSetupPath('/')).toBe('/profile/setup')
  expect(postLoginPath(null, '/g/abc?join=1')).toBe('/profile/setup?returnTo=%2Fg%2Fabc%3Fjoin%3D1')
  expect(postLoginPath(null, '/')).toBe('/profile/setup')
  expect(postLoginPath({ id: 'u1', nickname: '눈', avatarPath: null }, '/g/abc?join=1')).toBe('/g/abc?join=1')
})

test.each([
  ['?error=access_denied&error_description=User%20denied', '', true],
  ['', '#error=server_error&error_description=x', true],
  ['?code=abc', '', false],
  ['', '#access_token=t&refresh_token=r', false],
])('authErrorFrom(%j, %j) = %s', (search, hash, out) => expect(authErrorFrom({ search, hash })).toBe(out))

test('a failed refresh keeps a loaded profile but not a missing one', () => {
  const failed: ProfileLoad = { userId: 'u1', status: 'error' }
  const loaded: ProfileLoad = { userId: 'u1', status: 'ready', profile: { id: 'u1', nickname: '눈', avatarPath: null } }
  expect(refreshedLoad(loaded, failed)).toBe(loaded)
  // Right after complete_profile a kept "no profile" would send the user back to setup.
  expect(refreshedLoad({ userId: 'u1', status: 'ready', profile: null }, failed)).toBe(failed)
  expect(refreshedLoad({ userId: 'u0', status: 'ready', profile: loaded.profile }, failed)).toBe(failed)
})

test('the profile is kept for the next visit until it is gone or I sign out, and a failed load leaves it', () => {
  const ready: ProfileLoad = { userId: 'u1', status: 'ready', profile: { id: 'u1', nickname: '루돌프', avatarPath: null } }
  expect(keptProfile()).toBeNull()
  keepProfile(ready)
  expect(keptProfile()).toEqual(ready)
  keepProfile({ userId: 'u1', status: 'error' })
  expect(keptProfile()).toEqual(ready)
  keepProfile({ userId: 'u1', status: 'ready', profile: null })
  expect(keptProfile()).toBeNull()
  keepProfile(ready)
  keepProfile(null)
  expect(keptProfile()).toBeNull()
  localStorage.setItem('profile', '{broken')
  expect(keptProfile()).toBeNull()
})
