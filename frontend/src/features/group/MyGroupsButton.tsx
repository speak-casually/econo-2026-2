import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { fetchMyGroups, myGroupsTarget } from './home'

// Counts my groups on tap, so a group made or joined a moment ago is never missed.
export function MyGroupsButton() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function go() {
    if (!session) return navigate(myGroupsTarget(null))
    setBusy(true)
    try {
      navigate(myGroupsTarget(await fetchMyGroups(session.user.id)))
    } catch (e) {
      console.error('my groups load failed', e)
      // The my page lists every group and shows its own load error.
      navigate('/me')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={go}
      disabled={loading || busy}
      className="h-8 shrink-0 rounded-full border px-3 text-sm disabled:opacity-50"
    >
      내 그룹
    </button>
  )
}
