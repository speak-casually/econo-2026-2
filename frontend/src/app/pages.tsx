import { Link } from 'react-router'
import carolCredits from '../../public/carols/CREDITS.md?raw'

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

// The 캐롤 출처 link on the my page (FE-14). Bundled as text, so it renders as UTF-8 wherever the .md is served.
export function CarolCreditsPage() {
  return (
    <main className="px-4 pb-8">
      <pre className="whitespace-pre-wrap break-words text-sm">{carolCredits}</pre>
    </main>
  )
}
