import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { rng } from '../../design/art'
import { dotEnd, paintAll, paintSegment, type Pen, type Point, type Step, type Stroke } from './drawing'

const unit = (n: number) => Math.min(1, Math.max(0, n))

// The strokes of a card, painted at whatever size the canvas has. With a pen it also takes new strokes, by finger,
// mouse or stylus; without one it only shows them.
export function DrawCanvas({
  steps,
  pen,
  onStroke,
  ...props
}: {
  steps: readonly Step[]
  pen?: Pen
  onStroke?: (stroke: Stroke) => void
  className?: string
  'aria-label'?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef<{ pointerId: number; stroke: Stroke; random: () => number } | null>(null)

  // The observer also reports the first size, which inside a dialog is known only after it opens.
  useLayoutEffect(() => {
    const cv = ref.current!
    const observer = new ResizeObserver(() => {
      const ctx = cv.getContext('2d')!
      const dpr = Math.min(3, window.devicePixelRatio || 1) * 1.5
      cv.width = Math.round(cv.clientWidth * dpr)
      cv.height = Math.round(cv.clientHeight * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      paintAll(ctx, cv.clientWidth, cv.clientHeight, steps)
    })
    observer.observe(cv)
    return () => observer.disconnect()
  }, [steps])

  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const box = ref.current!.getBoundingClientRect()
    return [unit((e.clientX - box.left) / box.width), unit((e.clientY - box.top) / box.height)]
  }

  const segment = (stroke: Stroke, a: Point, b: Point, random: () => number) => {
    const cv = ref.current!
    paintSegment(cv.getContext('2d')!, stroke, a, b, cv.clientWidth, cv.clientHeight, random)
  }

  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!pen || live.current || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = pointOf(e)
    const stroke: Stroke = { ...pen, seed: (Math.random() * 1e9) | 0, points: [p] }
    live.current = { pointerId: e.pointerId, stroke, random: rng(stroke.seed) }
    segment(stroke, p, dotEnd(p), live.current.random)
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    const cur = live.current
    if (cur?.pointerId !== e.pointerId) return
    const width = ref.current!.clientWidth
    const height = ref.current!.clientHeight
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const p = pointOf(ev)
      const last = cur.stroke.points.at(-1)!
      if (Math.hypot((p[0] - last[0]) * width, (p[1] - last[1]) * height) < 0.8) continue
      cur.stroke.points.push(p)
      segment(cur.stroke, last, p, cur.random)
    }
  }

  // A second finger neither draws nor ends the first one's stroke.
  function end(e: PointerEvent<HTMLCanvasElement>) {
    const cur = live.current
    if (cur?.pointerId !== e.pointerId) return
    live.current = null
    onStroke?.(cur.stroke)
  }

  return (
    <canvas
      ref={ref}
      {...props}
      style={{ pointerEvents: pen ? 'auto' : 'none' }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  )
}
