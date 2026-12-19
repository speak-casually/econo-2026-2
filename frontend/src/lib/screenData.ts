import { useEffect, useEffectEvent, useState } from 'react'
import { toast } from '../design/toast'

// What each screen last loaded, so coming back shows it at once while the screen loads again. In memory only: a
// reload starts empty.
let kept = new Map<string, unknown>()

export const keptScreens = (): Map<string, unknown> => kept

// On every write of mine, and on sign-out. A new map, so a load that began before this cannot bring old data back.
export const forgetScreens = (): void => {
  kept = new Map()
}

export type ScreenData<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T | null }

// Loads on mount and again when `again` changes or retry() is called. Without a key nothing is kept, for screens that
// copy the data into a form or play it once. load gets what is on screen, for a part that may fail on its own, and
// returns null when there is nothing to show, which is never kept.
export function useScreenData<T>(key: string | null, load: (shown: T | null) => Promise<T | null>, again: unknown = null) {
  const [state, setState] = useState<ScreenData<T>>(() => {
    const data = key === null ? undefined : (kept.get(key) as T | undefined)
    return data === undefined ? { status: 'loading' } : { status: 'ready', data }
  })
  const [attempt, setAttempt] = useState(0)

  const loadNow = useEffectEvent(() => load(state.status === 'ready' ? state.data : null))
  const show = useEffectEvent((data: T | null, into: Map<string, unknown>) => {
    if (key !== null) {
      if (data === null) into.delete(key)
      else into.set(key, data)
    }
    // Nothing new: keep the same object, so the screen does not draw again.
    if (state.status === 'ready' && JSON.stringify(state.data) === JSON.stringify(data)) return
    setState({ status: 'ready', data })
  })
  const fail = useEffectEvent(() => {
    if (state.status === 'ready') toast('최신 내용을 불러오지 못했어요')
    else setState({ status: 'error' })
  })

  useEffect(() => {
    let stale = false
    const into = kept
    loadNow().then(
      (data) => !stale && show(data, into),
      (e) => {
        console.error('screen load failed', e)
        if (!stale) fail()
      },
    )
    return () => {
      stale = true
    }
  }, [attempt, again])

  function retry() {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }
  return { state, retry }
}
