import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { AuthContext, fetchProfile, saveKakaoToken, type Profile } from './auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined until the first auth event says whether anyone is signed in.
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [loaded, setLoaded] = useState<{ userId: string; profile: Profile | null } | null>(null)
  const [kakaoMessageConsent, setKakaoMessageConsent] = useState<boolean | null>(null)
  const userId = session?.user.id

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_OUT') setKakaoMessageConsent(null)
      // Deferred: awaiting another supabase call inside this callback deadlocks the auth lock.
      if (event === 'SIGNED_IN' && s) setTimeout(() => saveKakaoToken(s).then(setKakaoMessageConsent))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return
    let stale = false
    fetchProfile(userId).then(
      (profile) => stale || setLoaded({ userId, profile }),
      (e) => console.error('profile load failed', e),
    )
    return () => {
      stale = true
    }
  }, [userId])

  const refreshProfile = useCallback(async () => {
    if (userId) setLoaded({ userId, profile: await fetchProfile(userId) })
  }, [userId])

  const profileLoaded = !!userId && loaded?.userId === userId
  return (
    <AuthContext
      value={{
        session: session ?? null,
        profile: profileLoaded ? loaded.profile : null,
        loading: session === undefined || (!!userId && !profileLoaded),
        kakaoMessageConsent,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext>
  )
}
