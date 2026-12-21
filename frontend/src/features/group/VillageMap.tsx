import { memo, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { useNavigate } from 'react-router'
import land1 from '../../assets/village-1.webp'
import land2 from '../../assets/village-2.webp'
import land3 from '../../assets/village-3.webp'
import land4 from '../../assets/village-4.webp'
import land5 from '../../assets/village-5.webp'
import land6 from '../../assets/village-6.webp'
import { paint, Painted } from '../../design/Painted'
import { Art } from '../../design/Svg'
import { FOREST, villageMap, type Villager } from './village'

// By ring count, made by scripts/tree-images.mjs from villageLand.
const LAND = [land1, land2, land3, land4, land5, land6]

const ZOOM_STEP = 1.3
const ZOOM_MAX = 1.7

// onInvite is null once nobody can be invited; the empty lot goes with it.
export const VillageMap = memo(function VillageMap({
  name,
  villagers,
  onInvite,
  bottomInset,
}: {
  name: string
  villagers: Villager[]
  onInvite: (() => void) | null
  bottomInset?: number
}) {
  const navigate = useNavigate()
  const lot = onInvite !== null
  const latest = useMemo(() => villageMap(villagers, lot), [villagers, lot])
  // A reload's village waits until its picture and land are ready, so names never stand at the houses of the one before.
  const [map, setMap] = useState(latest)
  useEffect(() => {
    if (latest === map) return
    let gone = false
    const land = new Image()
    land.src = LAND[latest.rings - 1]
    // Shown even if one fails: Painted has its own way out.
    Promise.allSettled([paint(latest.picture, latest.W, latest.H), land.decode()]).then(() => {
      if (!gone) setMap(latest)
    })
    return () => {
      gone = true
    }
  }, [latest, map])
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; l: number; t: number; moved: boolean } | null>(null)
  // Outlives the drag: the click that ends a drag comes after pointerup.
  const dragged = useRef(false)

  const [zoom, setZoom] = useState(1)
  // How far out it goes is known once the box has a size: as far as shows every house.
  const [farthest, setFarthest] = useState(0)
  // The point of the map to keep in the middle while the zoom changes.
  const held = useRef<{ x: number; y: number } | null>(null)

  // Screen pixels per unit of the map: a desktop stretches a small village to fill the box and steps back from a big one.
  function view() {
    const el = box.current!
    const svg = el.querySelector<SVGSVGElement>(':scope > svg')!
    const k = svg.clientWidth / svg.viewBox.baseVal.width || 1
    const inset = bottomInset ?? 0
    return {
      el,
      svg,
      k,
      inset,
      look: (x: number, y: number) =>
        el.scrollTo(x * k - el.clientWidth / 2, y * k - (el.clientHeight - inset) / 2),
    }
  }

  const lookAtStart = useEffectEvent(() => {
    const { el, k, look } = view()
    // The houses reach further above the plaza's foot than below it.
    look(map.cx, map.cy - 28)
    // Everyone's village is the same, so my house can be out of sight at first: then the view starts at my house.
    // On a phone the bottom sheet covers the foot of the map.
    if (!map.mine) return
    const x = map.mine.x * k - el.scrollLeft, y = map.mine.y * k - el.scrollTop
    const foot = el.clientHeight - (bottomInset !== undefined ? bottomInset : el.clientHeight < 500 ? 110 : 0)
    if (x < 48 || x > el.clientWidth - 48 || y < 66 || y > foot - 32) look(map.mine.x, map.mine.y - 16)
  })
  // Only once: a reload that brings a new box or member must not move the map under someone looking around.
  useLayoutEffect(() => lookAtStart(), [])

  const lookAtHeld = useEffectEvent(() => {
    if (held.current) view().look(held.current.x, held.current.y)
    held.current = null
  })
  useLayoutEffect(() => {
    lookAtHeld()
  }, [zoom])

  function zoomBy(by: number) {
    const { el, svg, k, inset } = view()
    const b = el.getBoundingClientRect(), v = svg.getBoundingClientRect()
    held.current = { x: (b.left + b.width / 2 - v.left) / k, y: (b.top + (b.height - inset) / 2 - v.top) / k }
    // The forest around the clearing may run off the edges.
    const { width, height } = svg.viewBox.baseVal
    const whole = Math.min(0.75, (zoom * el.clientWidth) / k / (width - 1.6 * FOREST), (zoom * el.clientHeight) / k / (height - 1.6 * FOREST))
    setFarthest(whole)
    const next = Math.min(ZOOM_MAX, Math.max(whole, zoom * by))
    if (next === whole) held.current = { x: width / 2, y: height / 2 }
    setZoom(next)
  }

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
        className={`vmap${map.rings > 2 ? ' far' : ''}${zoom < 0.6 ? ' tiny' : ''}`}
        style={{ '--map-w': `${map.W}px`, '--map-r': map.H / map.W, '--zoom': zoom } as CSSProperties}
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
        <img src={LAND[map.rings - 1]} width={map.W} height={map.H} alt="" draggable={false} />
        <Painted className="vpic" svg={map.picture} w={map.W} h={map.H} />
        <Art html={map.svg} />
      </div>
      <span className="chip vstage">{map.stage === 2 ? '2단계 · 큰 숲속 마을' : '1단계 · 아늑한 숲속 마을'}</span>
      <div className="vzoom" role="group" aria-label="지도 크기">
        <button type="button" className="iconbtn" aria-label="지도 확대" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(ZOOM_STEP)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M12 6v12M6 12h12" />
          </svg>
        </button>
        <button type="button" className="iconbtn" aria-label="지도 축소" disabled={zoom <= farthest} onClick={() => zoomBy(1 / ZOOM_STEP)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M6 12h12" />
          </svg>
        </button>
        {map.mine && (
          <button type="button" className="iconbtn" aria-label="내 집으로 이동" onClick={() => view().look(map.mine!.x, map.mine!.y - 16)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9" />
            </svg>
          </button>
        )}
      </div>
      <span className="vhint">‹ 끌어서 마을 둘러보기 ›</span>
    </div>
  )
})
