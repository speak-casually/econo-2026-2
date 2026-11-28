import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './auth'

export function RequireAuth({ children, profile: needsProfile = false }: { children: ReactNode; profile?: boolean }) {
  const { session, profile, loading } = useAuth()
  const { pathname, search } = useLocation()
  if (loading) return null
  if (!session) return <Navigate to={`/login?returnTo=${encodeURIComponent(pathname + search)}`} replace />
  if (needsProfile && !profile) return <Navigate to="/profile/setup" replace />
  return children
}

export const RequireProfile = ({ children }: { children: ReactNode }) => (
  <RequireAuth profile>{children}</RequireAuth>
)
