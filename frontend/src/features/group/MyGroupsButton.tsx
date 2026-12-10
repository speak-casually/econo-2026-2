import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { fetchMyGroups, myGroupsTarget } from './home'

// Counts my groups on tap, so a group made or joined a moment ago is never missed.
export function MyGroupsButton({ current, className }: { current: boolean; className: string }) {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function go() {
    if (!session) return navigate(myGroupsTarget(null, pathname + search))
    setBusy(true)
    setFailed(false)
    try {
      navigate(myGroupsTarget(await fetchMyGroups(session.user.id), pathname + search))
    } catch (e) {
      console.error('my groups load failed', e)
      // Stay on this screen; the label turns into a retry.
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={go}
      disabled={loading || busy}
      aria-current={current ? 'true' : undefined}
      className={className}
    >
      {failed ? '다시 시도' : '비공개 그룹'}
      {failed && (
        <span role="alert" className="sr-only">
          내 그룹을 불러오지 못했어요
        </span>
      )}
    </button>
  )
}
