import { useEffect, useRef, useState } from 'react'
import { useCarol } from '../carol/carol'
import { carolOnPlayerState } from './open'

// The slice of the IFrame Player API this screen uses (developers.google.com/youtube/iframe_api_reference).
type YTPlayer = { destroy(): void }
type YTApi = {
  Player: new (
    host: HTMLElement,
    options: {
      videoId: string
      width: string
      height: string
      playerVars: { playsinline: 1 }
      events: { onReady(): void; onStateChange(e: { data: number }): void; onError(): void }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTApi
    onYouTubeIframeAPIReady?: () => void
  }
}

let youtubeApi: Promise<YTApi> | undefined

// Loaded once, on the first song, and shared by every player after it.
function loadYoutubeApi(): Promise<YTApi> {
  youtubeApi ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      youtubeApi = undefined
      script.remove()
      reject(new Error('YouTube IFrame API did not load'))
    }
    // iframe_api can load while the widget script it pulls in is blocked, and then ready never fires.
    const timer = setTimeout(fail, 15_000)
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer)
      resolve(window.YT!)
    }
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      clearTimeout(timer)
      fail()
    }
    document.head.append(script)
  })
  return youtubeApi
}

const CAROL_REASON = 'youtube'

type PlayerState = 'loading' | 'ready' | 'unavailable'

// YouTube's own player, at least 200×200 as the embed rules ask, with its ads left as they are.
export function YoutubePlayer({ videoId, title }: { videoId: string; title: string | null }) {
  const { pauseFor, resume } = useCarol()
  const hostRef = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<PlayerState>('loading')

  useEffect(() => {
    const host = hostRef.current!
    let player: YTPlayer | undefined
    let gone = false
    loadYoutubeApi().then(
      (YT) => {
        if (gone) return
        // The API replaces this element with its iframe, so React never owns it.
        const target = document.createElement('div')
        host.append(target)
        player = new YT.Player(target, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { playsinline: 1 },
          events: {
            onReady: () => setState('ready'),
            onStateChange: (e) => {
              const carol = carolOnPlayerState(e.data)
              if (carol === 'pause') pauseFor(CAROL_REASON)
              if (carol === 'resume') resume(CAROL_REASON)
            },
            onError: () => {
              setState('unavailable')
              resume(CAROL_REASON)
            },
          },
        })
      },
      (e: unknown) => {
        console.error(e)
        if (!gone) setState('unavailable')
      },
    )
    return () => {
      gone = true
      player?.destroy()
      host.replaceChildren()
      resume(CAROL_REASON)
    }
  }, [videoId, pauseFor, resume])

  return (
    <div className="flex flex-col gap-2">
      {state === 'unavailable' ? (
        <p role="status" className="rounded-lg bg-field p-4 text-center text-sm">
          지금은 들을 수 없는 노래예요
          {title && <span className="mt-1 block font-semibold">{title}</span>}
        </p>
      ) : (
        <>
          <p className="text-sm text-subtle">광고가 나올 수 있어요 · 재생 중에는 캐롤이 멈춰요</p>
          {title && <p className="truncate font-semibold">{title}</p>}
        </>
      )}
      <div className="relative h-56 w-full overflow-hidden rounded-lg bg-field" hidden={state === 'unavailable'}>
        {state === 'loading' && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">음반을 불러오는 중이에요</p>
        )}
        <div ref={hostRef} className="size-full" />
      </div>
    </div>
  )
}
