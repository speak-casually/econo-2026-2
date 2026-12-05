import { useRef } from 'react'
import { useWidth } from '../../lib/useWidth'
import { TREE } from '../tree/tree'
import { clampSpot, resolveSpots, type Spot } from './boxShape'
import type { BoxArt } from './gift'
import { Draggable } from './Draggable'
import { GiftBox3D } from './GiftBox3D'

// One scale for the whole room, so a box is the same size beside the tree in every house: 0.62 px per unit of box
// size in a room 560px wide.
const FLOOR_SCALE = 0.62 / 560

// The tree and the floor around it. Boxes stand on the floor at their spot, or where the house lays them out when
// they have none. Nothing here counts them. With mine the sender's own box can be dragged, or moved with the
// arrow keys, anywhere on the floor; the picture is then not one image, so the caller labels around it.
export function GiftFloor({
  boxes,
  mine,
  label,
}: {
  boxes: readonly (BoxArt & { id: string; spot: Spot | null })[]
  mine?: { art: BoxArt; spot: Spot; onMove(spot: Spot): void }
  label?: string
}) {
  const [room, width] = useWidth<HTMLDivElement>(448)
  const band = useRef<HTMLDivElement>(null)
  const scale = width * FLOOR_SCALE
  const spots = resolveSpots(boxes)

  return (
    <div
      ref={room}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label || mine ? undefined : true}
      className="relative aspect-[5/4] w-full overflow-hidden rounded-2xl bg-room"
    >
      <div className={`absolute top-[3%] left-1/2 h-[76%] ${TREE.aspect} -translate-x-1/2`}>
        <div className={TREE.art} />
      </div>
      <div ref={band} className="absolute inset-x-0 bottom-0 h-[34%] bg-floor">
        {boxes.map((b, i) => (
          <div
            key={b.id}
            className="absolute -translate-x-1/2 -translate-y-full opacity-90"
            style={{ left: `${spots[i].x * 100}%`, top: `${spots[i].y * 100}%`, zIndex: Math.round(spots[i].y * 100) }}
          >
            <Ground />
            <GiftBox3D art={b} scale={scale} rotY={-30} />
          </div>
        ))}
        {mine && (
          <Draggable
            area={band}
            x={mine.spot.x}
            y={mine.spot.y}
            onMove={(x, y) => mine.onMove(clampSpot({ x, y }))}
            label="내가 꾸민 선물상자. 끌거나 방향키로 옮겨요"
            className="-translate-x-1/2 -translate-y-full rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
            style={{ zIndex: 100 + Math.round(mine.spot.y * 100) }}
          >
            <Ground />
            <GiftBox3D art={mine.art} scale={scale} rotY={-30} />
          </Draggable>
        )}
      </div>
    </div>
  )
}

const Ground = () => <span className="absolute inset-x-[12%] bottom-0 h-3 rounded-full bg-black/15" />
