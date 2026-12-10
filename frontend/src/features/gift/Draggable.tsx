import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'

const ARROW: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

// Something that stands on an area at (x, y), fractions of the area, and can be dragged or nudged with the arrow
// keys. onMove gets the place it would go to and decides what is allowed, so the bounds stay with the caller.
// A touch or click that does not move calls onTap, as Enter and Space do.
export function Draggable({
  area,
  x,
  y,
  onMove,
  onTap,
  label,
  className = '',
  style,
  children,
  step = 0.03,
}: {
  area: RefObject<HTMLElement | null>
  x: number
  y: number
  onMove(x: number, y: number): void
  onTap?(): void
  label: string
  className?: string
  style?: CSSProperties
  children: ReactNode
  step?: number
}) {
  // Where the grab landed on the thing, so it does not jump to center on the finger, and whether it has moved.
  const grab = useRef<{ dx: number; dy: number; fromX: number; fromY: number; moved: boolean } | null>(null)

  function at(e: PointerEvent): [number, number] {
    const r = area.current?.getBoundingClientRect()
    return r && r.width > 0 && r.height > 0 ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : [x, y]
  }

  function down(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const [px, py] = at(e)
    grab.current = { dx: x - px, dy: y - py, fromX: e.clientX, fromY: e.clientY, moved: false }
  }

  function move(e: PointerEvent) {
    const g = grab.current
    if (!g) return
    // A shaky tap is still a tap.
    if (!g.moved && Math.hypot(e.clientX - g.fromX, e.clientY - g.fromY) < 5) return
    g.moved = true
    const [px, py] = at(e)
    onMove(px + g.dx, py + g.dy)
  }

  function up() {
    const g = grab.current
    grab.current = null
    if (g && !g.moved) onTap?.()
  }

  function key(e: KeyboardEvent) {
    const arrow = ARROW[e.key]
    if (arrow) {
      e.preventDefault()
      onMove(x + arrow[0] * step, y + arrow[1] * step)
    } else if (onTap && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      onTap()
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => (grab.current = null)}
      onKeyDown={key}
      className={`absolute cursor-grab touch-none select-none active:cursor-grabbing ${className}`}
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, ...style }}
    >
      {children}
    </div>
  )
}
