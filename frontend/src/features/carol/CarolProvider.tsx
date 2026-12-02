import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  CAROL_TRACKS,
  carolPressed,
  CarolContext,
  loadCarolOn,
  pauseCarol,
  resumeCarol,
  saveCarolOn,
  shouldPlay,
  toggleCarol,
  type CarolState,
} from './carol'

// NotAllowedError means autoplay is blocked and a gesture will retry; AbortError is a pause or
// track change cutting play() short. Anything else is a real failure worth seeing.
function logPlayError(e: unknown) {
  const name = e instanceof DOMException ? e.name : ''
  if (name !== 'NotAllowedError' && name !== 'AbortError') console.error('carol play failed', e)
}

// Mounted above the router so the <audio> outlives every route change.
export function CarolProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CarolState>(() => ({ on: loadCarolOn(), pausedBy: new Set() }))
  const [track, setTrack] = useState(0)
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement>(null)
  // Tracks that failed to load in a row; once every track has failed, stop skipping ahead.
  const failures = useRef(0)
  const play = shouldPlay(state)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!play) {
      audio.pause()
      return
    }
    // A returning "on" visit is blocked by autoplay until the first gesture. The HTML spec counts
    // pointerdown only for a mouse and pointerup for touch (iOS Safari follows it), so retry on both.
    const gestures = ['pointerdown', 'pointerup', 'keydown']
    function stop() {
      for (const g of gestures) removeEventListener(g, start, true)
    }
    function start(e?: Event) {
      // The bell's own click starts playback itself (see toggle); retrying here first would let
      // that click see the carol playing and switch it off.
      if (e?.target instanceof Element && e.target.closest('[data-carol]')) return
      audio!.play().then(stop, (err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError') return
        stop()
        logPlayError(err)
      })
    }
    for (const g of gestures) addEventListener(g, start, true)
    start()
    return stop
  }, [play, track])

  // On but silent (autoplay blocked, or paused by OS media controls): the tap means "start".
  // Saved only on a tap, so a first visit leaves no "off" behind.
  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (play && audio?.paused) audio.play().catch(logPlayError)
    else {
      saveCarolOn(!state.on)
      setState(toggleCarol)
    }
  }, [play, state.on])
  const pauseFor = useCallback((reason: string) => setState((s) => pauseCarol(s, reason)), [])
  const resume = useCallback((reason: string) => setState((s) => resumeCarol(s, reason)), [])

  const value = useMemo(
    () => ({ on: carolPressed(state, playing), playing, toggle, pauseFor, resume }),
    [state, playing, toggle, pauseFor, resume],
  )

  return (
    <CarolContext value={value}>
      {children}
      {CAROL_TRACKS.length > 0 && (
        <audio
          ref={audioRef}
          src={CAROL_TRACKS[track]}
          preload="none"
          loop={CAROL_TRACKS.length === 1}
          onPlay={() => setPlaying(true)}
          onPlaying={() => (failures.current = 0)}
          onPause={() => setPlaying(false)}
          onEnded={() => setTrack((t) => (t + 1) % CAROL_TRACKS.length)}
          onError={() => {
            if (++failures.current < CAROL_TRACKS.length) setTrack((t) => (t + 1) % CAROL_TRACKS.length)
          }}
        />
      )}
    </CarolContext>
  )
}
