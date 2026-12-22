import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { gift, giftTilt, rng, sticker } from '../../design/art'
import { Art } from '../../design/Svg'
import { toast } from '../../design/toast'
import { GIFT_LOOK, giftHex, moveSticker, turnSticker, type GiftSticker } from './gift'
import { clipToWrapping, dotEnd, paintFace, paintSegment, stagePoint, type Line, type Stroke, type Tool } from './strokes'

const stickerLook = (id: string) => GIFT_LOOK.stickers.find((s) => s.id === id)

const placed = (s: GiftSticker): CSSProperties => ({ left: `${s.x * 100}%`, top: `${s.y * 100}%`, rotate: s.r ? `${s.r}deg` : undefined })

// One sticker's picture: the crayon art, or the emoji of a sticker from before the art existed.
export const StickerArt = memo(function StickerArt({ id }: { id: string }) {
  const emoji = stickerLook(id)?.emoji
  if (!emoji) return <Art html={sticker(id)} />
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <text x="20" y="21" fontSize="28" textAnchor="middle" dominantBaseline="middle">
        {emoji}
      </text>
    </svg>
  )
})

// The box art's seed sets its tilt; the editor's canvas has to tilt with it.
const EDITOR_SEED = 2

// The outside of a box: its two colors, the drawing on its wrapping (art, an image address) and its stickers.
// With no size it is as wide as its parent. Decorative; the caller labels it.
export const GiftBoxArt = memo(function GiftBoxArt({
  boxColor,
  ribbonColor,
  stickers,
  art = '',
  size,
  seed = EDITOR_SEED,
  className = '',
  ref,
  children,
}: {
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  art?: string
  size?: number
  seed?: number
  className?: string
  ref?: Ref<HTMLDivElement>
  // The editor's canvas and its movable stickers, which replace the plain ones.
  children?: ReactNode
}) {
  // gift() numbers its clip paths on every call, so the same box must not be drawn again on each render.
  const html = useMemo(
    () => gift(giftHex('box', boxColor), giftHex('ribbon', ribbonColor), size ?? 80, seed, art),
    [boxColor, ribbonColor, size, seed, art],
  )
  const style: CSSProperties = size ? { width: size, height: size } : { width: '100%', aspectRatio: '1' }
  return (
    <div ref={ref} className={`gstage ${className}`} style={style}>
      <Art html={html} />
      {children ??
        stickers.map((s, i) => (
          <div key={`${i}:${s.id}`} className="gsk" style={placed(s)}>
            <StickerArt id={s.id} />
          </div>
        ))}
    </div>
  )
})

export type Pen = { tool: Tool; color: string; size: number }

const HOLD_TO_PEEL_MS = 600
const TURN_KEYS: Record<string, number> = { '[': -15, ']': 15 }
// A turn this close to upright or a quarter turn lands on it, so a sticker can be set straight again by hand.
const SNAP_DEG = 4
const NUDGE: Record<string, [number, number]> = {
  ArrowLeft: [-0.03, 0],
  ArrowRight: [0.03, 0],
  ArrowUp: [0, -0.03],
  ArrowDown: [0, 0.03],
}

// The 꾸미기 step: the box at full size, taking either pen strokes or sticker moves. The drawing sits on a canvas
// over the art, so the art itself is drawn without it.
export function GiftBoxStage({
  boxColor,
  ribbonColor,
  stickers,
  strokes,
  base,
  deco,
  pen,
  size,
  ref,
  onStroke,
  onStickers,
}: {
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  strokes: Stroke[]
  // The drawing the box was saved with, painted under the strokes.
  base: HTMLImageElement | null
  deco: 'draw' | 'sticker'
  pen: Pen
  size: number
  // The square stickers are placed in, so one dragged from the list can be dropped on it.
  ref: Ref<HTMLDivElement>
  onStroke(line: Line): void
  onStickers(next: GiftSticker[]): void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef<{ line: Line; random: () => number } | null>(null)
  const tilt = giftTilt(EDITOR_SEED)
  // The sticker last touched; it shows the handle that turns it.
  const [picked, setPicked] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    // Sharper than the screen so the crayon grain survives; capped so a 3x phone does not allocate 2000px squares.
    const scale = Math.min(3, window.devicePixelRatio || 1) * 1.5
    el.width = el.height = Math.round(size * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    clipToWrapping(ctx, size)
    paintFace(ctx, size, strokes, base)
  }, [size, strokes, base])

  const point = (e: PointerEvent) => stagePoint(e.clientX, e.clientY, e.currentTarget.parentElement!.getBoundingClientRect(), tilt)

  function startLine(e: PointerEvent<HTMLCanvasElement>) {
    if (deco !== 'draw') return
    e.preventDefault()
    const p = point(e)
    const line: Line = { tool: pen.tool, c: pen.color, size: pen.size, seed: (Math.random() * 1e9) | 0, p: [p] }
    const random = rng(line.seed)
    drawing.current = { line, random }
    paintSegment(e.currentTarget.getContext('2d')!, line, p, dotEnd(p), size, random)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function extendLine(e: PointerEvent<HTMLCanvasElement>) {
    const cur = drawing.current
    if (!cur) return
    const ctx = e.currentTarget.getContext('2d')!
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const p = stagePoint(ev.clientX, ev.clientY, e.currentTarget.parentElement!.getBoundingClientRect(), tilt)
      const last = cur.line.p.at(-1)!
      if (Math.hypot((p[0] - last[0]) * size, (p[1] - last[1]) * size) < 0.8) continue
      cur.line.p.push(p)
      paintSegment(ctx, cur.line, last, p, size, cur.random)
    }
  }

  function endLine() {
    const cur = drawing.current
    drawing.current = null
    if (cur) onStroke(cur.line)
  }

  return (
    <GiftBoxArt ref={ref} boxColor={boxColor} ribbonColor={ribbonColor} stickers={stickers} size={size} className={`on ${deco}`}>
      <canvas
        ref={canvas}
        aria-label="상자에 그림 그리는 곳"
        style={{ transform: `rotate(${tilt}deg)`, pointerEvents: deco === 'draw' ? undefined : 'none' }}
        onPointerDown={startLine}
        onPointerMove={extendLine}
        onPointerUp={endLine}
        onPointerCancel={endLine}
      />
      {stickers.map((s, i) => (
        <MovableSticker
          key={`${i}:${s.id}`}
          sticker={s}
          index={i}
          stickers={stickers}
          movable={deco === 'sticker'}
          picked={picked === i}
          onPick={() => setPicked(i)}
          onStickers={(next) => {
            if (next.length !== stickers.length) setPicked(null)
            onStickers(next)
          }}
        />
      ))}
    </GiftBoxArt>
  )
}

// Drag to move, hold still to peel off, drag the handle above it to turn; arrows, [ ], and Delete do the same from
// the keyboard.
function MovableSticker({
  sticker: s,
  index,
  stickers,
  movable,
  picked,
  onPick,
  onStickers,
}: {
  sticker: GiftSticker
  index: number
  stickers: GiftSticker[]
  movable: boolean
  picked: boolean
  onPick(): void
  onStickers(next: GiftSticker[]): void
}) {
  const drag = useRef<{ x: number; y: number; hold: number } | null>(null)
  const turning = useRef(false)
  const style = placed(s)
  if (!movable)
    return (
      <div className="gsk" style={style}>
        <StickerArt id={s.id} />
      </div>
    )

  const peel = () => onStickers(stickers.filter((_, i) => i !== index))

  function down(e: PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    onPick()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    el.classList.add('drag')
    const hold = window.setTimeout(() => {
      drag.current = null
      peel()
      toast('스티커를 뗐어요')
    }, HOLD_TO_PEEL_MS)
    drag.current = { x: e.clientX, y: e.clientY, hold }
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const cur = drag.current
    if (!cur) return
    if (Math.hypot(e.clientX - cur.x, e.clientY - cur.y) > 6) clearTimeout(cur.hold)
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    onStickers(moveSticker(stickers, index, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height))
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    if (drag.current) clearTimeout(drag.current.hold)
    drag.current = null
    e.currentTarget.classList.remove('drag')
  }

  // The handle sits straight above the centre, so pointing up is no turn.
  function turn(e: PointerEvent<HTMLSpanElement>) {
    if (!turning.current) return
    const c = e.currentTarget.parentElement!.getBoundingClientRect()
    const deg = (Math.atan2(e.clientY - (c.top + c.height / 2), e.clientX - (c.left + c.width / 2)) * 180) / Math.PI + 90
    const snapped = Math.round(deg / 90) * 90
    onStickers(turnSticker(stickers, index, Math.abs(deg - snapped) <= SNAP_DEG ? snapped : deg))
  }

  function key(e: KeyboardEvent) {
    if (e.key in TURN_KEYS) {
      e.preventDefault()
      onStickers(turnSticker(stickers, index, (s.r ?? 0) + TURN_KEYS[e.key]))
    }
    const by = NUDGE[e.key]
    if (by) {
      e.preventDefault()
      onStickers(moveSticker(stickers, index, s.x + by[0], s.y + by[1]))
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      peel()
    }
  }

  return (
    <div
      className={picked ? 'gsk picked' : 'gsk'}
      style={style}
      tabIndex={0}
      role="button"
      aria-label={`${stickerLook(s.id)?.label ?? '스티커'}, 끌어서 옮기기, 길게 눌러 떼기, [ ] 키로 돌리기`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      <StickerArt id={s.id} />
      {picked && (
        <span
          className="gsk-turn"
          aria-hidden="true"
          onPointerDown={(e) => {
            e.preventDefault()
            e.stopPropagation()
            turning.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={turn}
          onPointerUp={() => (turning.current = false)}
          onPointerCancel={() => (turning.current = false)}
        />
      )}
    </div>
  )
}
