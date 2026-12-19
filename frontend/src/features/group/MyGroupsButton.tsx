import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { Icon } from '../../design/Svg'
import { fetchMyGroups, lastGroupId, myGroupsTarget } from './home'

// The 그룹 tab. Counts my groups on tap, so a group made or joined a moment ago is never missed.
// current: a group screen is showing, so the tab is lit.
export function MyGroupsButton({ current }: { current: boolean }) {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function go() {
    if (loading || busy) return
    if (!session) return navigate(myGroupsTarget(null))
    setFailed(false)
    const last = lastGroupId(session.user.id)
    // Already there on the second tap of a double tap: replace, or Back would first return to the same group. Read
    // from the browser, as that tap comes before the new screen renders.
    if (last) return navigate(`/groups/${last}`, { replace: location.pathname === `/groups/${last}` })
    setBusy(true)
    try {
      navigate(myGroupsTarget(await fetchMyGroups(session.user.id)))
    } catch (e) {
      console.error('my groups load failed', e)
      // Stay on this screen; the label turns into a retry.
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    // A link like the other tabs. Where it leads depends on the groups I am in, so the tap decides.
    <a
      href="/me"
      onClick={(e) => {
        e.preventDefault()
        go()
      }}
      aria-current={current ? 'page' : undefined}
      aria-busy={busy}
    >
      <Icon name="group" />
      <span>{failed ? '다시 시도' : '그룹'}</span>
      {failed && (
        <span role="alert" className="sr">
          내 그룹을 불러오지 못했어요
        </span>
      )}
    </a>
  )
}
