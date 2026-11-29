import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { postLoginPath, useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'

// A cancelled or failed OAuth login leaves no new session: with none we show the error on /login,
// and an already signed-in user just goes back where they were.
export function AuthCallbackPage() {
  const { session, profile, loading, error } = useAuth()
  const [returnTo] = useState(() => sessionStorage.getItem('returnTo'))
  useEffect(() => sessionStorage.removeItem('returnTo'), [])
  if (loading || error) return <AuthPending />
  if (!session) {
    const params = new URLSearchParams({ error: '1' })
    if (returnTo) params.set('returnTo', returnTo)
    return <Navigate to={`/login?${params}`} replace />
  }
  return <Navigate to={postLoginPath(profile, returnTo)} replace />
}
