import { useEffect, useState } from 'react'
import { shareUrl, TOSS } from './toss'

// The link for a share sheet. The website knows it at once; Toss makes it, so it is null until then.
export function useShareUrl(path: string): { url: string | null; failed: boolean } {
  const [made, setMade] = useState<{ path: string; url: string | null } | null>(null)
  useEffect(() => {
    if (!TOSS) return
    let stale = false
    shareUrl(path).then(
      (url) => !stale && setMade({ path, url }),
      (e: unknown) => {
        console.error('toss share link failed', e)
        if (!stale) setMade({ path, url: null })
      },
    )
    return () => {
      stale = true
    }
  }, [path])
  if (!TOSS) return { url: location.origin + path, failed: false }
  const current = made?.path === path ? made : null
  return { url: current?.url ?? null, failed: !!current && !current.url }
}
