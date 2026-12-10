import { Link, Outlet, useLocation, useMatches, useParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { CarolButton } from '../features/carol/CarolButton'
import { MyGroupsButton } from '../features/group/MyGroupsButton'
import { NotifySheetProvider } from '../features/notify/NotifySheetProvider'
import type { Up } from './App'

export function Layout() {
  const { pathname, search } = useLocation()
  const params = useParams()
  const handle = useMatches().at(-1)?.handle as { up?: Up } | undefined
  const up = handle?.up?.(params, new URLSearchParams(search))
  const signedIn = !!useAuth().session
  const space = spaceOf(pathname)

  return (
    <div className="mx-auto min-h-svh max-w-app">
      <header className="flex flex-col gap-2 px-2 pt-2 pb-3">
        <div className="flex items-center gap-1">
          {up ? (
            <Link to={up} aria-label="뒤로" className="grid size-11 shrink-0 place-items-center text-2xl leading-none">
              ‹
            </Link>
          ) : (
            <span className="size-11 shrink-0" />
          )}
          <Link to="/" className="min-w-0 flex-1 truncate font-display text-xl leading-none">
            Christmas Gift For You
          </Link>
          {signedIn && (
            <Link to="/me" className="flex h-11 shrink-0 items-center rounded-full border-2 border-ink bg-white px-3 text-sm font-semibold">
              마이
            </Link>
          )}
          <CarolButton />
        </div>
        <nav aria-label="공간" className="mx-2 grid grid-cols-2 rounded-full border-2 border-ink bg-white p-1 text-sm font-bold">
          <Link to="/" aria-current={space === 'public' ? (pathname === '/' ? 'page' : 'true') : undefined} className={tab(space === 'public')}>
            공개 트리
          </Link>
          <MyGroupsButton current={space === 'group'} className={tab(space === 'group')} />
        </nav>
      </header>
      <NotifySheetProvider>
        <Outlet />
      </NotifySheetProvider>
    </div>
  )
}

const tab = (on: boolean) =>
  `flex min-h-11 items-center justify-center rounded-full disabled:opacity-50 ${on ? 'bg-ink text-snow' : 'text-subtle'}`

// Which of the two spaces a screen belongs to, for the tab that stays lit. The my page and sign-in belong to neither.
// Whole first segment only, so /cardsXYZ or /groups-x (404) lights nothing.
function spaceOf(pathname: string): 'public' | 'group' | null {
  const first = pathname.split('/')[1]
  if (pathname === '/' || first === 'cards') return 'public'
  if (first === 'groups' || first === 'g') return 'group'
  return null
}
