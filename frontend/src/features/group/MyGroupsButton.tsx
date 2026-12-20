import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { Icon } from '../../design/Svg'
import { lastGroupId } from './home'

// The 그룹 tab. Opens the group seen last on this device, or /groups, which finds one.
// current: a group screen is showing, so the tab is lit.
export function MyGroupsButton({ current }: { current: boolean }) {
  const { session, loading } = useAuth()
  const navigate = useNavigate()

  return (
    // A link like the other tabs. The last group is read on the tap, as it changes without a render here.
    <a
      href="/groups"
      onClick={(e) => {
        e.preventDefault()
        if (!session && !loading) return navigate('/login')
        const last = session && lastGroupId(session.user.id)
        const to = last ? `/groups/${last}` : '/groups'
        // Read from the browser, as the second tap of a double tap comes before the new screen renders.
        const here = location.pathname
        // A group still loading, remembered once it shows, or the form for a first group: looking again would add a
        // step to Back, or empty the form.
        if (!last && /^\/groups\/[^/]+$/.test(here)) return
        // Already there: replace, or Back would first return to the same group.
        navigate(to, { replace: here === to })
      }}
      aria-current={current ? 'page' : undefined}
    >
      <Icon name="group" />
      <span>그룹</span>
    </a>
  )
}
