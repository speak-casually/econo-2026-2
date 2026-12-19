import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// One sticker in an editor's list: a tap puts it on a spot the editor picks, a drag carries it to where it is let go.
export function StickerPick({
  art,
  label,
  disabled,
  onPick,
  onDrop,
}: {
  art: ReactNode
  label: string
  disabled: boolean
  onPick(): void
  onDrop(clientX: number, clientY: number): void
}) {
  const start = useRef<{ x: number; y: number } | null>(null)
  // The browser sends a click after a drag too; it must not add a second sticker.
  const dragged = useRef(false)
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null)

  function move(e: PointerEvent) {
    const from = start.current
    if (!from || (!dragged.current && Math.hypot(e.clientX - from.x, e.clientY - from.y) <= 6)) return
    dragged.current = true
    setHeld({ x: e.clientX, y: e.clientY })
  }

  function end() {
    start.current = null
    setHeld(null)
  }

  return (
    <button
      type="button"
      className="swatch pick"
      aria-label={`${label} 스티커 붙이기`}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { x: e.clientX, y: e.clientY }
        dragged.current = false
      }}
      onPointerMove={move}
      onPointerUp={(e) => {
        if (start.current && dragged.current) onDrop(e.clientX, e.clientY)
        end()
      }}
      onPointerCancel={end}
      onClick={(e) => {
        // detail is 0 for a click from the keyboard, which no drag comes before.
        if (e.detail === 0 || !dragged.current) onPick()
      }}
    >
      <span style={{ width: 26, height: 26 }}>{art}</span>
      {label}
      {held &&
        createPortal(
          <div className="gsk held" aria-hidden="true" style={{ left: held.x, top: held.y }}>
            {art}
          </div>,
          document.body,
        )}
    </button>
  )
}
