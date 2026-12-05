import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { postLoginPath, useAuth } from './auth'
import { AuthPending } from './AuthPending'

export function RequireAuth({ children, profile: needsProfile = false }: { children: ReactNode; profile?: boolean }) {
  const { session, profile, loading, error } = useAuth()
  const { pathname, search } = useLocation()
  if (loading || error) return <AuthPending />
  if (!session) return <Navigate to={`/login?returnTo=${encodeURIComponent(pathname + search)}`} replace />
  if (needsProfile && !profile) return <Navigate to={postLoginPath(null, pathname + search)} replace />
  return children
}

export const RequireProfile = ({ children }: { children: ReactNode }) => (
  <RequireAuth profile>{children}</RequireAuth>
)
