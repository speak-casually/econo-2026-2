import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import { safeReturnTo } from '../lib/returnTo'
import { supabase } from '../lib/supabase'
import { TOSS, tossAuthCode } from '../lib/toss'

export type Profile = { id: string; nickname: string; avatarPath: string | null }

export type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  // Signed in but the profile could not be loaded; refreshProfile() retries.
  error: boolean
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

const KEPT_PROFILE = 'profile'

// My profile as last loaded on this device, so a page starts loading its own data at once instead of after the
// profile. It is loaded again behind it. Storage can throw in private modes; the page then waits as on a first visit.
export function keptProfile(): ProfileLoad | null {
  try {
    const profile = JSON.parse(localStorage.getItem(KEPT_PROFILE) ?? 'null') as Profile | null
    return profile && { userId: profile.id, status: 'ready', profile }
  } catch {
    return null
  }
}

// A failed load says nothing about the profile, so it leaves the kept one. null is for sign-out.
export function keepProfile(load: ProfileLoad | null): void {
  if (load?.status === 'error') return
  try {
    if (load?.profile) localStorage.setItem(KEPT_PROFILE, JSON.stringify(load.profile))
    else localStorage.removeItem(KEPT_PROFILE)
  } catch {
    // See keptProfile.
  }
}

// Only an error from refreshing a loaded profile keeps the old one, so the screen stays up.
export function refreshedLoad(prev: ProfileLoad | null, next: ProfileLoad): ProfileLoad {
  return next.status === 'error' && prev?.status === 'ready' && prev.profile && prev.userId === next.userId ? prev : next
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

const KAKAO_TOKEN_SENT = 'kakaoTokenSent'

// Only a hash is kept so a second copy of the refresh token does not outlive the session in localStorage.
const tokenHash = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

// Message consent is read with kakao_message_ready() (FE-18), not from this save.
export async function saveKakaoToken(session: Session): Promise<void> {
  const refresh_token = session.provider_refresh_token
  if (!refresh_token || session.user.app_metadata.provider !== 'kakao') return
  // SIGNED_IN also fires on session restore and tab refocus with the same token; a stale resend could
  // overwrite a newer token saved from another device.
  const hash = await tokenHash(refresh_token)
  if (localStorage.getItem(KAKAO_TOKEN_SENT) === hash) return
  const { error } = await supabase.functions.invoke('save-kakao-token', { body: { refresh_token } })
  if (error) {
    console.warn('save-kakao-token failed', error)
    return
  }
  localStorage.setItem(KAKAO_TOKEN_SENT, hash)
}

export function forgetKakaoToken(): void {
  localStorage.removeItem(KAKAO_TOKEN_SENT)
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

// Toss allows no other login in a mini app. Its one-time code becomes a one-time token of this user's own account here.
export async function signInWithToss(): Promise<void> {
  const code = await tossAuthCode()
  const { data, error } = await supabase.functions.invoke<{ token_hash: string }>('toss-login', { body: { code } })
  if (error) throw error
  if (!data?.token_hash) throw new Error('toss-login gave no token')
  const verified = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: 'email' })
  if (verified.error) throw verified.error
}

// Signs out this device only. The local session goes first, so a failed server call still signs the device out.
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) console.warn('sign-out revoke failed', error)
}

const setupPath = (base: '/contact/setup' | '/profile/setup', returnTo: string | null): string => {
  const target = safeReturnTo(returnTo)
  return target === '/' ? base : `${base}?returnTo=${encodeURIComponent(target)}`
}

// Toss has no contact step: the app sends no texts or mails there.
export const contactSetupPath = (returnTo: string | null): string =>
  TOSS ? safeReturnTo(returnTo) : setupPath('/contact/setup', returnTo)
export const profileSetupPath = (returnTo: string | null): string => setupPath('/profile/setup', returnTo)

export const postLoginPath = (profile: Profile | null, returnTo: string | null): string =>
  profile ? safeReturnTo(returnTo) : profileSetupPath(returnTo)

// Supabase reports a failed or cancelled OAuth login as ?error= or #error= on the callback URL.
export const authErrorFrom = ({ search, hash }: { search: string; hash: string }): boolean =>
  new URLSearchParams(search).has('error') || new URLSearchParams(hash.slice(1)).has('error')
