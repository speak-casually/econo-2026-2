import { useEffect, useEffectEvent, useState } from 'react'
import { toast } from '../design/toast'

// What each screen last loaded, so coming back shows it at once while the screen loads again. In memory only: a
// reload starts empty.
export type Kept = { data: unknown; at: number }
let kept = new Map<string, Kept>()

export const keptScreens = (): Map<string, Kept> => kept

export const isFresh = (entry: Kept | undefined, ms: number): boolean => entry !== undefined && Date.now() - entry.at < ms

// On every write of mine, and on sign-out. A new map, so a load that began before this cannot bring old data back.
export const forgetScreens = (): void => {
  kept = new Map()
}

// For a write that changes little, instead of forgetting it all: fix returns each entry as it should now be, or
// undefined to forget it. at: 0 shows it but loads it again on the next visit. A new map, for the same reason as above.
export const correctScreens = (fix: (key: string, entry: Kept) => Kept | undefined): void => {
  kept = new Map([...kept].flatMap(([key, entry]): [string, Kept][] => {
    const next = fix(key, entry)
    return next ? [[key, next]] : []
  }))
}

// Asks once per `ms` for a small answer that several screens share; a failure is asked again next time.
export function keepFor<T>(key: string, ms: number, ask: () => Promise<T>): Promise<T> {
  const held = kept.get(key)
  if (held && isFresh(held, ms)) return held.data as Promise<T>
  const into = kept
  const answer = ask()
  into.set(key, { data: answer, at: Date.now() })
  answer.catch(() => into.get(key)?.data === answer && into.delete(key))
  return answer
}

export type ScreenData<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T | null }

// Loads on mount and again when `again` changes or retry() is called. Without a key nothing is kept, for screens that
// copy the data into a form or play it once. load gets what is on screen, for a part that may fail on its own, and
// returns null when there is nothing to show, which is never kept. What was kept less than freshMs ago is not loaded
// again at all.
export function useScreenData<T>(key: string | null, load: (shown: T | null) => Promise<T | null>, again: unknown = null, freshMs = 0) {
  const [state, setState] = useState<ScreenData<T>>(() => {
    const data = key === null ? undefined : (kept.get(key)?.data as T | undefined)
    return data === undefined ? { status: 'loading' } : { status: 'ready', data }
  })
  const [attempt, setAttempt] = useState(0)
  // Kept data is on screen and its reload has not answered yet.
  const [refreshing, setRefreshing] = useState(() => state.status === 'ready' && key !== null && !isFresh(kept.get(key), freshMs))

  const loadNow = useEffectEvent(() => load(state.status === 'ready' ? state.data : null))
  const show = useEffectEvent((data: T | null, into: Map<string, Kept>) => {
    setRefreshing(false)
    if (key !== null) {
      if (data === null) into.delete(key)
      else into.set(key, { data, at: Date.now() })
    }
    // Nothing new: keep the same object, so the screen does not draw again.
    if (state.status === 'ready' && JSON.stringify(state.data) === JSON.stringify(data)) return
    setState({ status: 'ready', data })
  })
  const fail = useEffectEvent(() => {
    setRefreshing(false)
    if (state.status === 'ready') toast('최신 내용을 불러오지 못했어요')
    else setState({ status: 'error' })
  })

  useEffect(() => {
    if (key !== null && isFresh(kept.get(key), freshMs)) return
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
  }, [key, freshMs, attempt, again])

  function retry() {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }

  // For a list that grew by a page. Not while refreshing: that answer would bring back the shorter list.
  function update(data: T) {
    const entry = key === null ? undefined : kept.get(key)
    if (key !== null && entry) kept.set(key, { ...entry, data })
    setState({ status: 'ready', data })
  }
  return { state, retry, refreshing, update }
}
