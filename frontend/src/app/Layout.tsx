import { Link, Outlet } from 'react-router'
import { CarolButton } from '../features/carol/CarolButton'
import { MyGroupsButton } from '../features/group/MyGroupsButton'
import { NotifySheetProvider } from '../features/notify/NotifySheetProvider'

export function Layout() {
  return (
    <div className="mx-auto min-h-svh max-w-app">
      <header className="flex items-center justify-between gap-2 px-4 py-3">
        <Link to="/" className="truncate font-semibold">
          🎄 Christmas Gift For You
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <MyGroupsButton />
          <CarolButton />
        </div>
      </header>
      <NotifySheetProvider>
        <Outlet />
      </NotifySheetProvider>
    </div>
  )
}
