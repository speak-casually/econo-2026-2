import { useState } from 'react'
import { useWidth } from '../../lib/useWidth'
import { clampSpot, resolveSpots, type Spot } from '../gift/boxShape'
import type { BoxArt } from '../gift/gift'
import { Draggable } from '../gift/Draggable'
import { GiftBox3D } from '../gift/GiftBox3D'
import { moundScale, splitPile, stackLifts } from './plaza'

// px on screen per unit of box size, per px of pile width. A default box then covers about a quarter of the pile's
// width, the same reach stackLifts uses, so a box is lifted exactly when it is drawn over another.
const PILE_SCALE = 0.0013

// The ground under the plaza's big tree. Its spots are fractions of this area, which keeps one size whatever the
// group's size. Boxes stand at their spot, or where the pile lays them out, in the order given; one that lands on
// an earlier box sits on top of it. Only the newest stand in 3D, the older ones fold into a mound that grows but
// is never counted. A box this screen has not seen before drops in. With mine the sender's own box can be dragged,
// or moved with the arrow keys; the area is then a group of controls instead of one picture.
export function PlazaPile({
  boxes,
  mine,
  label,
}: {
  boxes: readonly (BoxArt & { id: string; spot: Spot | null })[]
  mine?: { art: BoxArt; spot: Spot; onMove(spot: Spot): void }
  label?: string
}) {
  const [area, width] = useWidth<HTMLDivElement>(180)
  const scale = width * PILE_SCALE
  // Spots come from the whole pile, so a box keeps its place when older ones fold into the mound.
  const all = resolveSpots(boxes)
  const { shown, buried } = splitPile(boxes)
  const spots = all.slice(buried)
  const standing = shown.map((b, i) => ({ spot: spots[i], size: b.size }))
  const lifts = stackLifts(mine ? [...standing, { spot: mine.spot, size: mine.art.size }] : standing)

  // A box is new when it was not in the last list; the first list is all old, so a pile that loads does not rain
  // down. Kept until the list changes again, so a box does not fall twice.
  const ids = boxes.map((b) => b.id)
  const key = ids.join()
  const [seen, setSeen] = useState({ key, fresh: new Set<string>() })
  if (seen.key !== key) {
    const before = new Set(seen.key.split(','))
    setSeen({ key, fresh: new Set(ids.filter((id) => !before.has(id))) })
  }

  const place = (spot: Spot, lift: number) => ({
    top: `calc(${spot.y * 100}% - ${lift * scale}px)`,
    zIndex: Math.round(spot.y * 100 + lift),
  })

  return (
    <div
      ref={area}
      role={label ? (mine ? 'group' : 'img') : undefined}
      aria-label={label}
      aria-hidden={label || mine ? undefined : true}
      className="relative isolate aspect-[2/1] w-full"
    >
      {buried > 0 && <Mound scale={moundScale(buried)} />}
      {shown.map((b, i) => (
        <div
          key={b.id}
          data-testid="plaza-box"
          className="absolute -translate-x-1/2 -translate-y-full"
          style={{ left: `${spots[i].x * 100}%`, ...place(spots[i], lifts[i]) }}
        >
          <div className={seen.fresh.has(b.id) ? 'motion-safe:animate-plaza-drop' : undefined}>
            {lifts[i] === 0 && <Ground />}
            <GiftBox3D art={b} scale={scale} rotY={-30} />
          </div>
        </div>
      ))}
      {mine && (
        <Draggable
          area={area}
          x={mine.spot.x}
          y={mine.spot.y}
          onMove={(x, y) => mine.onMove(clampSpot({ x, y }))}
          label="내가 꾸민 선물상자. 끌거나 방향키로 옮겨요"
          className="-translate-x-1/2 -translate-y-full rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
          style={{ ...place(mine.spot, lifts[lifts.length - 1]), zIndex: 1000 }}
        >
          <Ground />
          <GiftBox3D art={mine.art} scale={scale} rotY={-30} />
        </Draggable>
      )}
    </div>
  )
}

const Ground = () => <span className="absolute inset-x-[12%] bottom-0 h-2 rounded-full bg-black/15" />

// Older boxes as one heap of flat parcels behind the tree's trunk, from a small heap to the whole width.
function Mound({ scale }: { scale: number }) {
  return (
    <svg
      data-testid="plaza-mound"
      viewBox="0 0 100 50"
      className="absolute bottom-[65%] left-1/2 -translate-x-1/2"
      style={{ width: `${40 + 55 * scale}%` }}
      aria-hidden="true"
    >
      <ellipse cx="50" cy="44" rx="48" ry="6" className="fill-black/10" />
      <path d="M4 44 Q20 8 50 6 Q80 8 96 44 Z" className="fill-plaza-snow-shade" />
      <rect x="14" y="28" width="18" height="14" rx="1.5" className="fill-gift-red" />
      <rect x="30" y="18" width="16" height="13" rx="1.5" className="fill-gift-green" />
      <rect x="44" y="9" width="14" height="12" rx="1.5" className="fill-gift-gold" />
      <rect x="54" y="22" width="18" height="15" rx="1.5" className="fill-gift-navy" />
      <rect x="68" y="30" width="17" height="12" rx="1.5" className="fill-gift-pink" />
      <rect x="34" y="31" width="20" height="12" rx="1.5" className="fill-gift-cream" />
      <path d="M23 28 V42 M38 18 V31 M51 9 V21 M63 22 V37 M76.5 30 V42 M44 31 V43" className="stroke-white/80" strokeWidth="2" />
    </svg>
  )
}
