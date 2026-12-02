import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { AuthContext, authView, forgetKakaoToken, loadProfile, saveKakaoToken, type ProfileLoad } from './auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [load, setLoad] = useState<ProfileLoad | null>(null)
  const [kakaoMessageConsent, setKakaoMessageConsent] = useState<boolean | null>(null)
  const userId = session?.user.id

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_OUT') {
        setKakaoMessageConsent(null)
        forgetKakaoToken()
      }
      // Deferred: awaiting another supabase call inside this callback deadlocks the auth lock.
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && s) setTimeout(() => saveKakaoToken(s).then((c) => c !== null && setKakaoMessageConsent(c)))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return
    let stale = false
    loadProfile(userId).then((l) => stale || setLoad(l))
    return () => {
      stale = true
    }
  }, [userId])

  const refreshProfile = useCallback(async () => {
    if (!userId) return
    // Only an error goes back to loading; refreshing a loaded profile keeps the screen up.
    setLoad((l) => (l?.status === 'error' ? null : l))
    const next = await loadProfile(userId)
    setLoad((l) => (next.status === 'error' && l?.status === 'ready' && l.userId === userId ? l : next))
  }, [userId])

  return <AuthContext value={{ ...authView(session, load), kakaoMessageConsent, refreshProfile }}>{children}</AuthContext>
}
