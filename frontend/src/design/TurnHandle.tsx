import { useRef } from 'react'
import { normalTurn } from './turn'

// A turn this close to upright or a quarter turn lands on it, so a sticker can be set straight again by hand.
const SNAP_DEG = 4

// The ↻ handle above a placed sticker. It sits inside the sticker, so it turns with it; dragging it turns the
// sticker to point at the finger. Its pointer events stop here, so a turn never moves or peels the sticker.
export function TurnHandle({ onTurn }: { onTurn(deg: number): void }) {
  const turning = useRef(false)
  return (
    <span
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
        // The handle starts straight above the centre, so pointing up is no turn.
        const deg = (Math.atan2(e.clientY - (c.top + c.height / 2), e.clientX - (c.left + c.width / 2)) * 180) / Math.PI + 90
        const snapped = Math.round(deg / 90) * 90
        onTurn(normalTurn(Math.abs(deg - snapped) <= SNAP_DEG ? snapped : deg))
      }}
      onPointerUp={(e) => {
        e.stopPropagation()
        turning.current = false
      }}
      onPointerCancel={() => (turning.current = false)}
    />
  )
}
