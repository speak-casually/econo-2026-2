import { Link, Outlet } from 'react-router'
import { CarolButton } from '../features/carol/CarolButton'

export function Layout() {
  return (
    <div className="mx-auto min-h-svh max-w-[480px]">
      <header className="flex items-center justify-between px-4 py-3">
        <Link to="/" className="font-semibold">
          🎄 Christmas Gift For You
        </Link>
        <CarolButton />
      </header>
      <Outlet />
    </div>
  )
}
