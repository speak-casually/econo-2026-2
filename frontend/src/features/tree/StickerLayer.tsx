import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { sticker as stickerArt } from '../../design/art'
import { Art } from '../../design/Svg'
import { toast } from '../../design/toast'
import { TURN_KEYS } from '../../design/turn'
import { TurnHandle } from '../../design/TurnHandle'
import { moveSticker, removeSticker, stickerLabel, turnSticker, type CardSticker } from './stickers'

const HOLD_MS = 600
// A finger resting on a sticker wobbles a little; less than this is still a press, not a drag.
const SLOP_PX = 6
const KEY_STEP = 0.02

type Edit = (change: (list: CardSticker[]) => CardSticker[]) => void

// The stickers on the editor's card: drag to move, hold to take off, drag the ↻ above the last one touched to turn it.
// Arrow keys, [ ], and Delete do the same.
// It fills its parent, the card, and reads positions against it. locked: shown but not touchable (while drawing).
export function StickerLayer({ stickers, locked, onEdit }: { stickers: readonly CardSticker[]; locked: boolean; onEdit: Edit }) {
  const press = useRef<{ index: number; x: number; y: number; dragging: boolean } | null>(null)
  const hold = useRef(0)
  // The sticker last touched; it shows the handle that turns it.
  const [picked, setPicked] = useState<number | null>(null)
  useEffect(() => () => clearTimeout(hold.current), [])

  function takeOff(index: number) {
    setPicked(null)
    onEdit((list) => removeSticker(list, index))
    toast('스티커를 뗐어요')
  }

  function down(e: PointerEvent<HTMLButtonElement>, index: number) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setPicked(index)
    press.current = { index, x: e.clientX, y: e.clientY, dragging: false }
    clearTimeout(hold.current)
    hold.current = window.setTimeout(() => {
      press.current = null
      takeOff(index)
    }, HOLD_MS)
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    const p = press.current
    if (!p) return
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= SLOP_PX) return
    p.dragging = true
    clearTimeout(hold.current)
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    const y = (e.clientY - box.top) / box.height
    onEdit((list) => moveSticker(list, p.index, x, y))
  }

  function up() {
    clearTimeout(hold.current)
    press.current = null
  }

  function key(e: KeyboardEvent<HTMLButtonElement>, index: number, s: CardSticker) {
    const step = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] }[e.key]
    if (step) onEdit((list) => moveSticker(list, index, s.x + step[0], s.y + step[1]))
    else if (e.key in TURN_KEYS) onEdit((list) => turnSticker(list, index, (s.r ?? 0) + TURN_KEYS[e.key]))
    else if (e.key === 'Delete' || e.key === 'Backspace') takeOff(index)
    else return
    e.preventDefault()
  }

  return stickers.map((s, i) => (
    <button
      key={i}
      type="button"
      className={`stk border-0 bg-transparent p-0${picked === i ? ' picked' : ''}`}
      style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, rotate: s.r ? `${s.r}deg` : undefined, pointerEvents: locked ? 'none' : 'auto' }}
      tabIndex={locked ? -1 : 0}
      aria-label={`${stickerLabel(s.id)} 스티커. 끌거나 화살표 키로 옮기고, [ ] 키로 돌리고, 길게 누르거나 Delete 키로 떼요`}
      onPointerDown={(e) => down(e, i)}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(e) => key(e, i, s)}
    >
      <Art html={stickerArt(s.id)} className="block size-full" />
      {picked === i && !locked && <TurnHandle onTurn={(r) => onEdit((list) => turnSticker(list, i, r))} />}
    </button>
  ))
}
