import { useRef, type ReactNode } from 'react'
import { Draggable } from './Draggable'
import { giftColor, type BoxArt } from './gift'
import { TRAY_BOUNDS, type Placement } from './layout'

export type TrayItem = {
  key: string
  // Read out for the item, which is a button.
  label: string
  at: Placement
  node: ReactNode
}

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.round(Math.min(hi, Math.max(lo, n)) * 1000) / 1000

// The inside of an open box seen from above, as big as the box's own floor, with its things lying on it. With
// onMove each thing can be dragged, or nudged with the arrow keys; without it they are plain buttons. Pressing one
// calls onPick.
export function GiftTray({
  art,
  items,
  selected = null,
  onMove,
  onPick,
}: {
  art: BoxArt
  items: readonly TrayItem[]
  selected?: string | null
  onMove?(key: string, x: number, y: number): void
  onPick?(key: string): void
}) {
  const tray = useRef<HTMLDivElement>(null)
  const { w, d } = art.size
  // The bigger the box, the bigger its tray, up to what the screen holds.
  const zoom = Math.min(1, 320 / w, 260 / d) * 1.9
  const width = Math.min(w * zoom, 480)

  return (
    <div
      ref={tray}
      className={`relative mx-auto touch-none rounded-[10px] ${giftColor('box', art.boxColor).swatch}`}
      style={{ width, maxWidth: '100%', aspectRatio: `${w} / ${d}` }}
    >
      <div className="pointer-events-none absolute inset-0 rounded-[10px] shadow-[inset_0_0_0_14px_rgb(0_0_0/0.08),inset_0_0_0_16px_rgb(255_255_255/0.5)]" />
      {items.map((it) => {
        const look = `-translate-x-1/2 -translate-y-1/2 drop-shadow-[0_3px_3px_rgb(0_0_0/0.18)] ${
          selected === it.key ? 'outline-2 outline-offset-4 outline-primary' : ''
        }`
        const style = { rotate: `${it.at.r}deg` }
        return onMove ? (
          <Draggable
            key={it.key}
            area={tray}
            x={it.at.x}
            y={it.at.y}
            onMove={(x, y) => onMove(it.key, clamp(x, TRAY_BOUNDS.x), clamp(y, TRAY_BOUNDS.y))}
            onTap={() => onPick?.(it.key)}
            label={`${it.label}. 끌거나 방향키로 옮겨요`}
            className={look}
            style={style}
          >
            {it.node}
          </Draggable>
        ) : (
          <button
            key={it.key}
            type="button"
            aria-label={it.label}
            onClick={() => onPick?.(it.key)}
            className={`absolute ${look}`}
            style={{ left: `${it.at.x * 100}%`, top: `${it.at.y * 100}%`, ...style }}
          >
            {it.node}
          </button>
        )
      })}
    </div>
  )
}
