import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  CAROL_TRACKS,
  CarolContext,
  loadCarolOn,
  pauseCarol,
  resumeCarol,
  saveCarolOn,
  shouldPlay,
  toggleCarol,
  type CarolState,
} from './carol'

// Mounted above the router so the <audio> outlives every route change.
export function CarolProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CarolState>(() => ({ on: loadCarolOn(), pausedBy: new Set() }))
  const [track, setTrack] = useState(0)
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement>(null)
  const play = shouldPlay(state)

  useEffect(() => saveCarolOn(state.on), [state.on])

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
    function start() {
      audio!.play().then(stop, () => {})
    }
    for (const g of gestures) addEventListener(g, start, true)
    start()
    return stop
  }, [play, track])

  const toggle = useCallback(() => setState(toggleCarol), [])
  const pauseFor = useCallback((reason: string) => setState((s) => pauseCarol(s, reason)), [])
  const resume = useCallback((reason: string) => setState((s) => resumeCarol(s, reason)), [])

  return (
    <CarolContext value={{ on: state.on, playing, toggle, pauseFor, resume }}>
      {children}
      {CAROL_TRACKS.length > 0 && (
        <audio
          ref={audioRef}
          src={CAROL_TRACKS[track]}
          preload="none"
          loop={CAROL_TRACKS.length === 1}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setTrack((t) => (t + 1) % CAROL_TRACKS.length)}
        />
      )}
    </CarolContext>
  )
}
