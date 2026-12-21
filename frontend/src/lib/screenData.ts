import { useEffect, useEffectEvent, useState } from 'react'
import { toast } from '../design/toast'

// What each screen last loaded, so coming back shows it at once while the screen loads again. In memory only: a
// reload starts empty.
export type Kept = { data: unknown; at: number }
let kept = new Map<string, Kept>()
// Loads warmScreen started, by key, so a screen opened while one runs waits for its answer instead of asking again.
let warming = new Map<string, Promise<unknown>>()
// Keys an open screen is loading itself, which warmScreen leaves alone.
const loading = new Set<string>()

export const keptScreens = (): Map<string, Kept> => kept

export const isFresh = (entry: Kept | undefined, ms: number): boolean => entry !== undefined && Date.now() - entry.at < ms

const onForgotten = new Set<() => void>()

export function onForgetScreens(listener: () => void): () => void {
  onForgotten.add(listener)
  return () => {
    onForgotten.delete(listener)
  }
}

// On every write of mine, and on sign-out. A new map, so a load that began before this cannot bring old data back.
export const forgetScreens = (): void => {
  kept = new Map()
  warming = new Map()
  onForgotten.forEach((tell) => tell())
}

// For a write that changes little, instead of forgetting it all: fix returns each entry as it should now be, or
// undefined to forget it. at: 0 shows it but loads it again on the next visit. A new map, for the same reason as above.
export const correctScreens = (fix: (key: string, entry: Kept) => Kept | undefined): void => {
  const before = kept
  kept = new Map([...before].flatMap(([key, entry]): [string, Kept][] => {
    const next = fix(key, entry)
    return next ? [[key, next]] : []
  }))
  warming = new Map()
  onCorrected.forEach((tell) => tell(before))
}

// Screens copy what was kept when they open, so a correction also has to reach the ones already open.
const onCorrected = new Set<(before: Map<string, Kept>) => void>()
export function useCorrected(tell: (before: Map<string, Kept>) => void): void {
  const told = useEffectEvent(tell)
  useEffect(() => {
    const listener = (before: Map<string, Kept>) => told(before)
    onCorrected.add(listener)
    return () => void onCorrected.delete(listener)
  }, [])
}

// Asks once per `ms` for a small answer that several screens share; a failure is asked again next time.
export function keepFor<T>(key: string, ms: number, ask: () => Promise<T>): Promise<T> {
  const held = kept.get(key)
  if (held && isFresh(held, ms)) return held.data as Promise<T>
  const answer = ask()
  kept.set(key, { data: answer, at: Date.now() })
  answer.catch(() => kept.get(key)?.data === answer && kept.delete(key))
  return answer
}

// Loads a screen before it is opened, so its first visit shows at once. Returns what it loaded; null when the screen is
// kept or already warming, or the load failed, and the screen then loads as usual when opened.
export async function warmScreen<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
  if (kept.has(key) || warming.has(key) || loading.has(key)) return null
  const into = kept
  const answer = load()
  warming.set(key, answer)
  try {
    const data = await answer
    // A write or a correction since then made a new map, and what this loaded may be older than it.
    if (data !== null && into === kept && !kept.has(key)) kept.set(key, { data, at: Date.now() })
    return data
  } catch {
    return null
  } finally {
    if (warming.get(key) === answer) warming.delete(key)
  }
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
    // Nothing new: keep the same object, so the screen does not draw again.
    const same = state.status === 'ready' && JSON.stringify(state.data) === JSON.stringify(data)
    const shown = same ? state.data : data
    if (key !== null) {
      if (shown === null) into.delete(key)
      else into.set(key, { data: shown, at: Date.now() })
    }
    if (!same) setState({ status: 'ready', data: shown })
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
    const warm = key === null ? undefined : (warming.get(key) as Promise<T | null> | undefined)
    if (key !== null) loading.add(key)
    ;(warm ?? loadNow())
      .then(
        (data) => !stale && show(data, into),
        (e) => {
          console.error('screen load failed', e)
          if (!stale) fail()
        },
      )
      .finally(() => key !== null && loading.delete(key))
    return () => {
      stale = true
    }
  }, [key, freshMs, attempt, again])

  useCorrected((before) => {
    const was = key === null ? undefined : before.get(key)
    const now = key === null ? undefined : kept.get(key)
    if (!was || !now || state.status !== 'ready' || (was.data === now.data && now.at !== 0)) return
    // A reload that began before the correction may have shown newer data that was not kept: do not go back to the old.
    const newer = state.data !== was.data
    if (!newer) setState({ status: 'ready', data: now.data as T })
    if (now.at === 0 || (newer && !isFresh(now, freshMs))) {
      setRefreshing(true)
      setAttempt((n) => n + 1)
    }
  })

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
