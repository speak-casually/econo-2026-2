import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useWidth } from '../../lib/useWidth'
import {
  bodyFaces,
  boxGeometry,
  heldPose,
  LID_TIMING,
  lidFaces,
  lidKeyframes,
  lidTransform,
  type BoxGeometry,
  type FaceSpec,
} from './boxShape'
import { giftColor, GIFT_LOOK, NO_RIBBON, type BoxArt } from './gift'

const stickerEmoji = (id: string) => GIFT_LOOK.stickers.find((s) => s.id === id)?.emoji

// A box drawn from six CSS-3D faces plus a lid, as wide as its size and scale say: scale is px on screen per unit
// of box size. The drawing is decorative, so the caller labels it. lid 'held' lifts the lid off, as a hand would.
export function GiftBox3D({
  art,
  scale,
  rotY = -32,
  lid = 'closed',
  lidRef,
  turning = false,
}: {
  art: BoxArt
  scale: number
  rotY?: number
  lid?: 'closed' | 'held'
  // The lid's own element, for the closing animation.
  lidRef?: RefObject<HTMLDivElement | null>
  // True while a finger turns it: the box follows at once instead of easing.
  turning?: boolean
}) {
  const g = boxGeometry(art.size, scale)
  const bodyClass = giftColor('box', art.boxColor).swatch
  const ribbonClass = art.ribbonColor === NO_RIBBON ? null : giftColor('ribbon', art.ribbonColor).swatch
  const face = (spec: FaceSpec, shadowed = false) => (
    <Face key={spec.key} spec={spec} g={g} art={art} bodyClass={bodyClass} ribbonClass={ribbonClass} shadowed={shadowed} />
  )
  return (
    <div className="grid place-items-center" style={{ width: g.width, height: g.height, perspective: Math.max(700, 900 * scale) }}>
      <div
        className={`relative size-0 transform-3d ${turning ? '' : 'motion-safe:transition-transform motion-safe:duration-500'}`}
        style={{ transform: `rotateX(-22deg) rotateY(${rotY}deg)` }}
      >
        {bodyFaces(g).map((spec) => face(spec, spec.shadowed && lid === 'closed'))}
        <div
          ref={lidRef}
          className="absolute transform-3d"
          style={{ transform: lid === 'held' ? lidTransform(g, heldPose(art.size)) : g.base }}
        >
          {lidFaces(g).map((spec) => face(spec))}
          {ribbonClass && <Bow g={g} ribbonClass={ribbonClass} />}
        </div>
      </div>
    </div>
  )
}

function Face({
  spec,
  g,
  art,
  bodyClass,
  ribbonClass,
  shadowed,
}: {
  spec: FaceSpec
  g: BoxGeometry
  art: BoxArt
  bodyClass: string
  ribbonClass: string | null
  shadowed: boolean
}) {
  const drawing = spec.art && art.faces[spec.art]
  const stickerSize = Math.min(spec.w, spec.h) * 0.22
  return (
    <div
      className={`absolute overflow-hidden rounded-[4px] backface-hidden shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)] ${bodyClass}`}
      style={{ width: spec.w, height: spec.h, left: -spec.w / 2, top: -spec.h / 2, transform: spec.transform }}
    >
      {ribbonClass && spec.ribbon && (
        <>
          <span className={`absolute inset-y-0 left-1/2 w-[14%] -translate-x-1/2 ${ribbonClass}`} />
          {spec.ribbon === 'vh' && <span className={`absolute inset-x-0 top-1/2 h-[14%] -translate-y-1/2 ${ribbonClass}`} />}
        </>
      )}
      {drawing && <img src={drawing} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full select-none" />}
      {spec.key === 'front' &&
        art.stickers.map((s, i) => {
          const emoji = stickerEmoji(s.id)
          return (
            emoji && (
              <span
                key={`${i}:${s.id}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 leading-none"
                style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, fontSize: stickerSize }}
              >
                {emoji}
              </span>
            )
          )
        })}
      {shadowed && (
        <span
          className="absolute inset-x-0"
          style={{ top: g.lidHeight - g.lift, height: 7 * g.scale, background: 'linear-gradient(rgb(0 0 0/0.16),rgb(0 0 0/0))' }}
        />
      )}
      {spec.shade > 0 && <span className="absolute inset-0 bg-black" style={{ opacity: spec.shade }} />}
    </div>
  )
}

// Two loops and a knot, lying on the lid.
function Bow({ g, ribbonClass }: { g: BoxGeometry; ribbonClass: string }) {
  const loop = g.W * 0.28
  const knot = g.W * 0.1
  const common = `absolute rounded-full shadow-sm ${ribbonClass}`
  return (
    <div className="absolute size-0 transform-3d" style={{ transform: `translate3d(0,${-g.lift - 1}px,${g.lidD / 2}px) rotateX(90deg)` }}>
      <span className={common} style={{ width: loop, height: loop * 0.6, left: -loop - knot / 3, top: -loop * 0.4, rotate: '-18deg' }} />
      <span className={common} style={{ width: loop, height: loop * 0.6, left: knot / 3, top: -loop * 0.4, rotate: '18deg' }} />
      <span className={common} style={{ width: knot * 1.4, height: knot * 1.4, left: -knot * 0.7, top: -knot * 0.7 }} />
    </div>
  )
}

// The room a box turns in. Dragging turns it, and so do the left and right arrows. rotY is owned by the caller so
// the turn carries from one step to the next.
export function BoxStage({
  art,
  rotY,
  onRotate,
  height = 340,
  lid = 'closed',
  closing,
  hint = '끌어서 돌려 보기',
  className = '',
}: {
  art: BoxArt
  rotY: number
  onRotate(next: (rotY: number) => number): void
  height?: number
  lid?: 'closed' | 'held'
  // Lowers the lid onto the box each time round changes, then calls onClosed. With reduced motion, or without
  // Web Animations, the lid is closed at once.
  closing?: { round: number; onClosed(): void }
  hint?: string | null
  className?: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>(420)
  const [grab, setGrab] = useState<number | null>(null)
  const lidEl = useRef<HTMLDivElement>(null)
  const scale = Math.min(1, width / 420)
  const round = closing?.round
  const closed = closing?.onClosed

  // One animation per round: a resize or a size change meanwhile does not restart it.
  const lower = useEffectEvent(() => {
    const el = lidEl.current
    if (!el) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) {
      closed?.()
      return
    }
    const animation = el.animate(lidKeyframes(boxGeometry(art.size, scale)), LID_TIMING)
    animation.onfinish = () => closed?.()
    return () => animation.cancel()
  })
  useEffect(() => {
    if (round !== undefined) return lower()
  }, [round])

  function move(e: PointerEvent) {
    if (grab === null) return
    onRotate((r) => r + (e.clientX - grab) * 0.6)
    setGrab(e.clientX)
  }
  function key(e: KeyboardEvent) {
    const turn = e.key === 'ArrowLeft' ? -15 : e.key === 'ArrowRight' ? 15 : 0
    if (!turn) return
    e.preventDefault()
    onRotate((r) => r + turn)
  }

  return (
    <div
      ref={ref}
      role="group"
      aria-label="상자 돌려 보기. 끌거나 좌우 방향키를 눌러요"
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setGrab(e.clientX)
      }}
      onPointerMove={move}
      onPointerUp={() => setGrab(null)}
      onPointerCancel={() => setGrab(null)}
      onKeyDown={key}
      className={`relative grid cursor-grab touch-none place-items-center rounded-2xl bg-room ${className}`}
      style={{ height }}
    >
      <GiftBox3D art={art} scale={scale} rotY={rotY} lid={lid} lidRef={lidEl} turning={grab !== null} />
      {hint && <p className="absolute bottom-2 left-3 text-xs text-muted">{hint}</p>}
    </div>
  )
}

// A box small enough to stand in a list, scaled so any size fills the width it is given.
export function GiftBoxThumb({ art, lid = 'closed' }: { art: BoxArt; lid?: 'closed' | 'held' }) {
  const [ref, width] = useWidth<HTMLDivElement>(80)
  const scale = width / ((art.size.w + art.size.d) * 0.95)
  return (
    <div ref={ref} aria-hidden className="grid aspect-square w-full place-items-center">
      <GiftBox3D art={art} scale={scale} rotY={-30} lid={lid} />
    </div>
  )
}
