import { Link, Outlet } from 'react-router'

export function Layout() {
  return (
    <div className="mx-auto min-h-svh max-w-[480px]">
      <header className="flex items-center justify-between px-4 py-3">
        <Link to="/" className="font-semibold">
          🎄 Christmas Gift For You
        </Link>
        <div className="flex items-center gap-2">
          <button type="button" className="rounded-lg border px-3 py-1 text-sm">
            내 그룹
          </button>
          {/* FE-14 fills this slot */}
          <span className="size-8" />
        </div>
      </header>
      <Outlet />
    </div>
  )
}
