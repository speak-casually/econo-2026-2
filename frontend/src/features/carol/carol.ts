import { createContext, useContext } from 'react'
import { TOSS } from '../../lib/toss'

// Played in order, then from the top. Put each file in public/carols/ and give it a row in
// public/carols/CREDITS.md, which the 캐롤 출처 page (/credits) shows as is.
// The Toss app is not about Christmas, so it has none and vite.config.ts leaves the files out.
export const CAROL_TRACKS: string[] = TOSS ? [] : [
  '/carols/jingle-bells.mp3',
  '/carols/we-wish-you-a-merry-christmas.mp3',
  '/carols/joy-to-the-world.mp3',
  '/carols/silent-night.mp3',
  '/carols/o-holy-night.mp3',
]

// pausedBy holds every caller that asked for silence; playback waits until all of them resume.
export type CarolState = { on: boolean; pausedBy: ReadonlySet<string> }

export const toggleCarol = (s: CarolState): CarolState => ({ ...s, on: !s.on })

export const pauseCarol = (s: CarolState, reason: string): CarolState =>
  s.pausedBy.has(reason) ? s : { ...s, pausedBy: new Set(s.pausedBy).add(reason) }

export function resumeCarol(s: CarolState, reason: string): CarolState {
  if (!s.pausedBy.has(reason)) return s
  const pausedBy = new Set(s.pausedBy)
  pausedBy.delete(reason)
  return { ...s, pausedBy }
}

export const shouldPlay = (s: CarolState): boolean => s.on && s.pausedBy.size === 0

// On but silent while it should play (autoplay blocked): a tap starts it, so the bell is not pressed yet.
export const carolPressed = (s: CarolState, playing: boolean): boolean => s.on && (playing || !shouldPlay(s))

const STORAGE_KEY = 'carol'

// On unless the bell switched it off: a first visit hears the carol from its first tap (autoplay
// waits for one), and only "off" is remembered against that.
export const carolOnFrom = (stored: string | null): boolean => stored !== 'off'

// Storage can throw (private mode, blocked site data); the carol then starts on and forgets.
export function loadCarolOn(): boolean {
  try {
    return carolOnFrom(localStorage.getItem(STORAGE_KEY))
  } catch {
    return true
  }
}

export function saveCarolOn(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    // Not saved; the next visit starts on again.
  }
}

export type Carol = {
  // What the bell shows and a tap switches off; see carolPressed.
  on: boolean
  playing: boolean
  toggle(): void
  pauseFor(reason: string): void
  resume(reason: string): void
}

export const CarolContext = createContext<Carol | null>(null)

export function useCarol(): Carol {
  const carol = useContext(CarolContext)
  if (!carol) throw new Error('useCarol outside <CarolProvider>')
  return carol
}
