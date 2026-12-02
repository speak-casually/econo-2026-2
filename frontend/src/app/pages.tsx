import { Link } from 'react-router'

export function Placeholder({ name }: { name: string }) {
  return <main className="p-4">{name}</main>
}

export function NotFound() {
  return (
    <main className="flex flex-col items-center gap-4 p-8">
      <p>페이지를 찾을 수 없어요</p>
      <Link to="/" className="rounded-lg border px-4 py-2">
        홈으로
      </Link>
    </main>
  )
}
