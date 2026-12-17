import { useLayoutEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { useNavigate } from 'react-router'
import { Art } from '../../design/Svg'
import { villageMap, type Villager } from './village'

// onInvite is null once nobody can be invited; the empty lot goes with it.
export function VillageMap({ name, villagers, onInvite }: { name: string; villagers: Villager[]; onInvite: (() => void) | null }) {
  const navigate = useNavigate()
  const lot = onInvite !== null
  const map = useMemo(() => villageMap(villagers, lot), [villagers, lot])
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; l: number; t: number; moved: boolean } | null>(null)
  // Outlives the drag: the click that ends a drag comes after pointerup.
  const dragged = useRef(false)

  useLayoutEffect(() => {
    const el = box.current!
    // A desktop stretches a small village to fill the box and steps back from a big one, so the map's own units are scaled.
    const svg = el.querySelector('svg')!
    const k = svg.clientWidth / svg.viewBox.baseVal.width || 1
    const look = (x: number, y: number) => el.scrollTo(x * k - el.clientWidth / 2, y * k - el.clientHeight / 2)
    // The houses reach further above the plaza's foot than below it.
    look(map.cx, map.cy - 28)
    // Everyone's village is the same, so my house can be out of sight at first: then the view starts at my house.
    // On a phone the buttons cover the foot of the map.
    if (!map.mine) return
    const x = map.mine.x * k - el.scrollLeft, y = map.mine.y * k - el.scrollTop
    const foot = el.clientHeight - (el.clientHeight < 500 ? 110 : 0)
    if (x < 48 || x > el.clientWidth - 48 || y < 66 || y > foot - 32) look(map.mine.x, map.mine.y - 16)
  }, [map])

  // Touch pans the scroller natively; this is the mouse.
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const el = e.currentTarget
    drag.current = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop, moved: false }
    dragged.current = false
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    const el = e.currentTarget
    if (!d.moved) {
      d.moved = dragged.current = true
      el.setPointerCapture(e.pointerId)
      el.classList.add('dragging')
    }
    el.scrollLeft = d.l - dx
    el.scrollTop = d.t - dy
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    drag.current = null
    e.currentTarget.classList.remove('dragging')
  }

  // The houses are SVG markup, not React elements, so their taps are read here.
  function tap(e: MouseEvent<HTMLDivElement>) {
    const target = e.target as Element
    if (dragged.current) {
      dragged.current = false
      return e.preventDefault()
    }
    if (target.closest('[data-lot]')) return onInvite?.()
    const go = target.closest('[data-go]')?.getAttribute('data-go')
    if (!go) return
    // A plain link would reload the app.
    e.preventDefault()
    navigate(go)
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target as Element).closest('[data-lot]')) return
    e.preventDefault()
    onInvite?.()
  }

  return (
    <div className="vmapbox">
      <div
        ref={box}
        className={map.lanes > 2 ? 'vmap far' : 'vmap'}
        style={{ '--map-w': `${map.W}px` } as CSSProperties}
        tabIndex={0}
        role="region"
        aria-label={`${name} 숲속 마을 지도, 끌거나 스크롤해서 둘러보기`}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onClick={tap}
        onKeyDown={key}
      >
        <Art html={map.svg} />
      </div>
      <span className="chip vstage">{map.stage === 2 ? '2단계 · 큰 숲속 마을' : '1단계 · 아늑한 숲속 마을'}</span>
      <span className="vhint">‹ 끌어서 마을 둘러보기 ›</span>
    </div>
  )
}
