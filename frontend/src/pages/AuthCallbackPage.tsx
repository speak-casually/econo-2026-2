import { Navigate, useLocation } from 'react-router'
import { authErrorFrom, postLoginPath, useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'

export function AuthCallbackPage() {
  const { session, profile, loading, error } = useAuth()
  const location = useLocation()
  const returnTo = sessionStorage.getItem('returnTo')
  const failed = authErrorFrom(location)
  if (!failed && (loading || error)) return <AuthPending />
  if (failed || !session) {
    const params = new URLSearchParams({ error: '1' })
    if (returnTo) params.set('returnTo', returnTo)
    return <Navigate to={`/login?${params}`} replace />
  }
  return <Navigate to={postLoginPath(profile, returnTo)} replace />
}
