import { Navigate } from 'react-router'
import { postLoginPath, useAuth } from '../auth/auth'

export function AuthCallbackPage() {
  const { session, profile, loading } = useAuth()
  if (loading) return null
  if (!session) return <Navigate to="/login" replace />
  return <Navigate to={postLoginPath(profile, sessionStorage.getItem('returnTo'))} replace />
}
