import { useEffect } from 'react'
import { useAuth } from '../auth/auth'
import { avatarUrl, cardImageUrl } from '../features/tree/api'
import { fetchAppConfig, phaseAt } from '../lib/time'
import { warmCardList } from '../pages/CardListPage'
import { warmGroupHome } from '../pages/GroupHomePage'
import { warmHome } from '../pages/HomePage'
import { warmMyPage } from '../pages/MyPage'
import { warmOpen } from '../pages/OpenPage'

// Late enough that the screen opened first has its answer, so warming does not slow it. The random part spreads the
// warming of everyone who opens the app at once from the same notification (the 12/25 opening) over five seconds.
const WARM_AFTER_MS = 1500
const WARM_SPREAD_MS = 5000
// What a phone shows of a tab before scrolling (7 on the card list at 390x844). Pictures, not the API, are what the
// home server's upload runs out of first under load.
const PICTURES = 8

// The pictures a screen's data names: a card's drawing and a person's avatar. Asked for now, the browser has them
// (max-age=3600) when the screen draws.
export function picturesIn(data: unknown): string[] {
  const found: string[] = []
  const walk = (value: unknown) => {
    if (found.length >= PICTURES || value === null || typeof value !== 'object') return
    for (const [field, v] of Object.entries(value)) {
      if (field === 'drawingPath' && typeof v === 'string') found.push(cardImageUrl(v))
      else if (field === 'avatarPath' && typeof v === 'string') found.push(avatarUrl(v))
      else walk(v)
    }
  }
  walk(data)
  return found.slice(0, PICTURES)
}

// Loads the tabs not open yet, one at a time, with the pictures they show first, so the first tap on each shows at once
// instead of after the server. 마이 shows my avatar from the profile rather than from its data.
// on: the tab bar shows. Coming back to it after a screen without one warms again what a save there forgot.
export function useWarmTabs(on: boolean): void {
  const { session, profile } = useAuth()
  const me = profile?.id
  const avatarPath = profile?.avatarPath
  const isAdmin = session?.user.app_metadata.role === 'admin'

  useEffect(() => {
    if (!on) return
    // 그룹 first: without a last group it takes two answers in a row (my groups, then the group), the others one.
    const tabs = [
      ...(me ? [() => warmGroupHome(me, isAdmin)] : []),
      warmCardList,
      warmHome,
      ...(me ? [async () => [await warmMyPage(me), { avatarPath }]] : []),
      ...(me
        ? [
            async () => {
              const config = await fetchAppConfig().catch(() => null)
              if (!config || phaseAt(config, new Date()) !== 'opened') return null
              return warmOpen(me)
            },
          ]
        : []),
    ]
    let stopped = false
    const timer = setTimeout(async () => {
      for (const warm of tabs) {
        if (stopped) return
        for (const url of picturesIn(await warm())) new Image().src = url
      }
    }, WARM_AFTER_MS + Math.random() * WARM_SPREAD_MS)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [on, me, avatarPath, isAdmin])
}
