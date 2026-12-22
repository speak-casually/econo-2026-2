import { useLayoutEffect, useRef } from 'react'
import { normalTurn } from './turn'

// A turn this close to upright or a quarter turn lands on it, so a sticker can be set straight again by hand.
const SNAP_DEG = 4

// The first ancestor that cuts off what overflows it: the edge the handle has to stay inside.
function clipOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') return p
  return null
}

// The ↻ handle above a placed sticker. It sits inside the sticker, so it turns with it; dragging it turns the
// sticker to point at the finger. Its pointer events stop here, so a turn never moves or peels the sticker.
// Where the edge of the card would cut the handle off and the other side of the sticker would not, it sits there
// instead; that is decided only between drags, so the handle never jumps under the finger.
export function TurnHandle({ onTurn }: { onTurn(deg: number): void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const turning = useRef(false)
  const flipped = useRef(false)

  const place = () => {
    const el = ref.current
    const clip = el && clipOf(el)
    if (!el || !clip || turning.current) return
    const h = el.getBoundingClientRect()
    const c = clip.getBoundingClientRect()
    const s = el.parentElement!.getBoundingClientRect()
    const inside = (dx: number, dy: number) =>
      h.left + dx >= c.left && h.right + dx <= c.right && h.top + dy >= c.top && h.bottom + dy <= c.bottom
    // The other side: the handle mirrored through the sticker's centre.
    const dx = 2 * (s.left + s.width / 2 - (h.left + h.width / 2))
    const dy = 2 * (s.top + s.height / 2 - (h.top + h.height / 2))
    if (inside(0, 0) || !inside(dx, dy)) return
    flipped.current = !flipped.current
    el.classList.toggle('flip', flipped.current)
  }
  // The sticker moves and turns by re-rendering; check again after each one.
  useLayoutEffect(place)

  return (
    <span
      ref={ref}
      className="turn-handle"
      aria-hidden="true"
      onPointerDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
        turning.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        e.stopPropagation()
        if (!turning.current) return
        const c = e.currentTarget.parentElement!.getBoundingClientRect()
        // Pointing where the handle sits, straight above the centre or below it when flipped, is no turn.
        const deg = (Math.atan2(e.clientY - (c.top + c.height / 2), e.clientX - (c.left + c.width / 2)) * 180) / Math.PI + (flipped.current ? -90 : 90)
        const snapped = Math.round(deg / 90) * 90
        onTurn(normalTurn(Math.abs(deg - snapped) <= SNAP_DEG ? snapped : deg))
      }}
      onPointerUp={(e) => {
        e.stopPropagation()
        turning.current = false
        place()
      }}
      onPointerCancel={() => {
        turning.current = false
        place()
      }}
    />
  )
}
