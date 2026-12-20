import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { forgetAllEntryDrafts } from '../features/gift/gift'
import { forgetScreens } from '../lib/screenData'
import { supabase } from '../lib/supabase'
import { AuthContext, authView, forgetKakaoToken, keepProfile, keptProfile, loadProfile, refreshedLoad, saveKakaoToken, type ProfileLoad } from './auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [load, setLoad] = useState<ProfileLoad | null>(keptProfile)
  const userId = session?.user.id
  // Only the load started last counts: the page is in use while the first one runs, so a save or a sign-out can come
  // before its answer.
  const latest = useRef(0)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_OUT') {
        forgetKakaoToken()
        forgetScreens()
        latest.current++
        keepProfile(null)
        forgetAllEntryDrafts()
      }
      // A session can be gone without a SIGNED_OUT here (storage cleared, signed out while the page was closed), and the
      // kept profile should not outlive it on a shared device.
      if (event === 'INITIAL_SESSION' && !s) keepProfile(null)
      // Deferred: awaiting another supabase call inside this callback deadlocks the auth lock.
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && s) setTimeout(() => void saveKakaoToken(s))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async (id: string) => {
    const mine = ++latest.current
    const next = await loadProfile(id)
    if (mine !== latest.current) return
    keepProfile(next)
    setLoad((l) => refreshedLoad(l, next))
  }, [])

  useEffect(() => {
    if (userId) void reload(userId)
  }, [userId, reload])

  const refreshProfile = useCallback(async () => {
    if (!userId) return
    // Only an error goes back to loading.
    setLoad((l) => (l?.status === 'error' ? null : l))
    await reload(userId)
  }, [userId, reload])

  return <AuthContext value={{ ...authView(session, load), refreshProfile }}>{children}</AuthContext>
}
