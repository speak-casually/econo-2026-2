import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import { safeReturnTo } from '../lib/returnTo'
import { supabase } from '../lib/supabase'

export type Profile = { id: string; nickname: string; avatarPath: string | null }

export type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  // Signed in but the profile could not be loaded; refreshProfile() retries.
  error: boolean
  // ponytail: delete with the login scope below once BE-16 ships; until then login is the only talk_message consent.
  kakaoMessageConsent: boolean | null
  refreshProfile(): Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth outside <AuthProvider>')
  return auth
}

// No entry for the current user means its profile is still loading.
export type ProfileLoad = { userId: string } & ({ status: 'error' } | { status: 'ready'; profile: Profile | null })

export async function loadProfile(userId: string): Promise<ProfileLoad> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nickname, avatar_path')
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    console.error('profile load failed', error)
    return { userId, status: 'error' }
  }
  const profile = data && { id: data.id, nickname: data.nickname, avatarPath: data.avatar_path }
  return { userId, status: 'ready', profile }
}

// session is undefined until the first auth event says whether anyone is signed in.
export function authView(session: Session | null | undefined, load: ProfileLoad | null) {
  const userId = session?.user.id
  const current = userId && load?.userId === userId ? load : null
  return {
    session: session ?? null,
    profile: current?.status === 'ready' ? current.profile : null,
    loading: session === undefined || (!!userId && !current),
    error: current?.status === 'error',
  }
}

// Returns talk_message consent, or null when the session is not a fresh Kakao login or the save failed.
export async function saveKakaoToken(session: Session): Promise<boolean | null> {
  const refresh_token = session.provider_refresh_token
  if (!refresh_token || session.user.app_metadata.provider !== 'kakao') return null
  const { data, error } = await supabase.functions.invoke<{ talk_message: boolean }>(
    'save-kakao-token',
    { body: { refresh_token } },
  )
  if (error || typeof data?.talk_message !== 'boolean') {
    console.warn('save-kakao-token failed', error)
    return null
  }
  return data.talk_message
}

export async function signInWithKakao(returnTo: string): Promise<void> {
  sessionStorage.setItem('returnTo', safeReturnTo(returnTo))
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    // ponytail: drop scopes on BE-16 wiring day; FE-18's 권한 허용 (/auth/kakao-consent) then asks for talk_message.
    options: { redirectTo: location.origin + '/auth/callback', scopes: 'talk_message' },
  })
  if (error) throw error
}

// Signs out this device only. The local session goes first, so a failed server call still signs the device out.
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) console.warn('sign-out revoke failed', error)
}

export const postLoginPath = (profile: Profile | null, returnTo: string | null): string => {
  const target = safeReturnTo(returnTo)
  if (profile) return target
  return target === '/' ? '/profile/setup' : `/profile/setup?returnTo=${encodeURIComponent(target)}`
}

// Supabase reports a cancelled or failed OAuth login on the callback URL, in the query (PKCE) or the hash (implicit).
export const authErrorFrom = ({ search, hash }: { search: string; hash: string }): boolean =>
  new URLSearchParams(search).has('error') || new URLSearchParams(hash.slice(1)).has('error')
