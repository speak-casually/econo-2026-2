import { Navigate, useLocation } from 'react-router'
import { authErrorFrom, postLoginPath, useAuth } from '../auth/auth'

export function AuthCallbackPage() {
  const { session, profile, loading } = useAuth()
  const location = useLocation()
  const returnTo = sessionStorage.getItem('returnTo')
  if (authErrorFrom(location)) {
    const params = new URLSearchParams({ error: '1' })
    if (returnTo) params.set('returnTo', returnTo)
    return <Navigate to={`/login?${params}`} replace />
  }
  if (loading) return null
  if (!session) return <Navigate to="/login" replace />
  return <Navigate to={postLoginPath(profile, returnTo)} replace />
}
