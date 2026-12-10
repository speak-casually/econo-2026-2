import { useState } from 'react'
import { useWidth } from '../../lib/useWidth'
import { clampSpot, type Spot } from '../gift/boxShape'
import type { BoxArt } from '../gift/gift'
import { Draggable } from '../gift/Draggable'
import { GiftBox3D } from '../gift/GiftBox3D'
import { BIG_TREE } from './houseTree'
import { HouseTree } from './HouseTree'
import { clearOfTree, depth, moundScale, pileSpots, splitPile, stackLifts, TREE_SHARE, TRUNK } from './plaza'

// px on screen per unit of box size, per px of pile width. A default box then covers about a fifth of the pile's
// width, a little less than stackLifts reaches, so boxes stay small enough to leave the tree above them in view.
const PILE_SCALE = 0.0011

// The plaza's big tree and the ground around it. Spots are fractions of the ground, which keeps one size whatever
// the group's size. The tree stands at TRUNK, so boxes behind that line sit behind it and the rest in front, and it
// rises above the ground by the margin on top. Boxes stand at their spot, or where the pile lays them out, in the order given; one that lands on
// an earlier box sits on top of it. Only the newest stand in 3D, the older ones fold into a mound that grows but
// is never counted. A box this screen has not seen before drops in. With mine the sender's own box can be dragged,
// or moved with the arrow keys; the area is then a group of controls instead of one picture. Mine stands where the
// plaza will draw it: in place of its own box when id names one in boxes, otherwise last, and at the pile's next
// free spot while it has none.
export function PlazaPile({
  boxes,
  mine,
  label,
}: {
  boxes: readonly (BoxArt & { id: string; spot: Spot | null })[]
  mine?: { id?: string; art: BoxArt; spot: Spot | null; onMove(spot: Spot): void }
  label?: string
}) {
  const [area, width] = useWidth<HTMLDivElement>(180)
  const scale = width * PILE_SCALE
  const tree = width * TREE_SHARE
  const pile = mine ? withMine(boxes, mine) : boxes
  // Spots come from the whole pile, so a box keeps its place when older ones fold into the mound.
  const all = pileSpots(pile)
  const { shown, buried } = splitPile(pile)
  const spots = all.slice(buried)
  const lifts = stackLifts(shown.map((b, i) => ({ spot: spots[i], size: b.size })))
  const mineAt = pile.findIndex((b) => b.id === MINE)
  // A box old enough to sit in the mound still has to be movable here; it stands on the ground.
  const mineSpot = all[mineAt]
  const mineLift = mineAt >= buried ? lifts[mineAt - buried] : 0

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
    zIndex: depth(spot, lift),
  })

  return (
    <div
      ref={area}
      role={label ? (mine ? 'group' : 'img') : undefined}
      aria-label={label}
      aria-hidden={label || mine ? undefined : true}
      className="relative isolate aspect-[2/1] w-full"
      style={{ marginTop: tree * 1.2 - TRUNK.y * (width / 2) }}
    >
      {/* The drawing's last 4 of 120 units are snow under the trunk. */}
      <div
        className="absolute -translate-x-1/2"
        style={{ top: `calc(${TRUNK.y * 100}% - ${tree * (116 / 100)}px)`, left: `${TRUNK.x * 100}%`, zIndex: depth(TRUNK, 0) }}
      >
        <HouseTree decor={BIG_TREE} size={tree} />
      </div>
      {buried > 0 && <Mound scale={moundScale(buried)} />}
      {shown.map((b, i) =>
        b.id === MINE ? null : (
          <div
            key={b.id}
            data-testid="plaza-box"
            aria-hidden="true"
            className="absolute -translate-x-1/2 -translate-y-full"
            style={{ left: `${spots[i].x * 100}%`, ...place(spots[i], lifts[i]) }}
          >
            <div className={seen.fresh.has(b.id) ? 'motion-safe:animate-plaza-drop' : undefined}>
              {lifts[i] === 0 && <Ground />}
              <GiftBox3D art={b} scale={scale} rotY={-30} />
            </div>
          </div>
        ),
      )}
      {mine && (
        <Draggable
          area={area}
          x={mineSpot.x}
          y={mineSpot.y}
          onMove={(x, y) => mine.onMove(clearOfTree(clampSpot({ x, y })))}
          label="내가 꾸민 선물상자. 끌거나 방향키로 옮겨요"
          className="-translate-x-1/2 -translate-y-full rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
          style={place(mineSpot, mineLift)}
        >
          <Ground />
          <GiftBox3D art={mine.art} scale={scale} rotY={-30} />
        </Draggable>
      )}
    </div>
  )
}

const MINE = 'mine'

// The pile with the box being placed in its plaza order: in place of its stored self when editing, else newest.
function withMine(
  boxes: readonly (BoxArt & { id: string; spot: Spot | null })[],
  mine: { id?: string; art: BoxArt; spot: Spot | null },
): (BoxArt & { id: string; spot: Spot | null })[] {
  const box = { ...mine.art, id: MINE, spot: mine.spot }
  const at = mine.id === undefined ? -1 : boxes.findIndex((b) => b.id === mine.id)
  return at < 0 ? [...boxes, box] : boxes.map((b, i) => (i === at ? box : b))
}

const Ground = () => <span className="absolute inset-x-[12%] bottom-0 h-2 rounded-full bg-black/15" />

// Three rows of parcels, back to front, in a 100 x 40 drawing.
const MOUND_PARCELS: readonly [number, number, string][] = [
  [32, 3, 'fill-gift-gold'], [50, 3, 'fill-gift-red'],
  [14, 14, 'fill-gift-green'], [32, 14, 'fill-gift-pink'], [50, 14, 'fill-gift-navy'], [68, 14, 'fill-gift-mint'],
  [5, 26, 'fill-gift-red'], [23, 26, 'fill-gift-cream'], [41, 26, 'fill-gift-green'], [59, 26, 'fill-gift-gold'], [77, 26, 'fill-gift-pink'],
]

// Older boxes as one heap of parcels just behind the trunk, under the tree and the 3D boxes. It grows from under
// half the ground's width to three quarters, so it shows on both sides of the tree.
function Mound({ scale }: { scale: number }) {
  return (
    <svg
      data-testid="plaza-mound"
      viewBox="0 0 100 40"
      className="absolute left-1/2 -translate-x-1/2 -translate-y-full"
      style={{ width: `${45 + 30 * scale}%`, top: `${(TRUNK.y - 0.05) * 100}%` }}
      aria-hidden="true"
    >
      <ellipse cx="50" cy="38" rx="48" ry="2" className="fill-black/10" />
      {MOUND_PARCELS.map(([x, y, fill]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="17" height="12" rx="1.5" className={fill} />
          <path d={`M${x + 8.5} ${y} v12`} className="stroke-white/80" strokeWidth="2" />
        </g>
      ))}
    </svg>
  )
}
