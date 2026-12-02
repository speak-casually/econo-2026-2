import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { authErrorFrom, postLoginPath, useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'

// The URL is read once: supabase-js clears the hash after it parses the callback.
export function AuthCallbackPage() {
  const { session, profile, loading, error } = useAuth()
  const [returnTo] = useState(() => sessionStorage.getItem('returnTo'))
  const [failed] = useState(() => authErrorFrom(window.location))
  useEffect(() => sessionStorage.removeItem('returnTo'), [])
  if (loading || error) return <AuthPending />
  if (failed && session) {
    // /login would send a signed-in user straight on without the notice.
    return (
      <main className="flex min-h-[60svh] flex-col items-center justify-center gap-4 p-6">
        <p role="alert">카카오 로그인을 마치지 못했어요. 이전 로그인은 그대로예요</p>
        <Link to={postLoginPath(profile, returnTo)} replace className="rounded-lg border px-4 py-2">
          계속하기
        </Link>
      </main>
    )
  }
  if (failed || !session) {
    const params = new URLSearchParams({ error: '1' })
    if (returnTo) params.set('returnTo', returnTo)
    return <Navigate to={`/login?${params}`} replace />
  }
  return <Navigate to={postLoginPath(profile, returnTo)} replace />
}
