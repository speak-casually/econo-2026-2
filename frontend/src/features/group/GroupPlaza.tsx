import { Link } from 'react-router'
import { useWidth } from '../../lib/useWidth'
import type { BoxLook, Group } from './home'
import { BIG_TREE, EMPTY_TREE, type TreeDecor } from './houseTree'
import { HouseTree } from './HouseTree'
import { plazaLayout, type PlazaLayout } from './plaza'
import { PlazaPile } from './PlazaPile'

const ROOFS = ['fill-gift-green', 'fill-gift-navy', 'fill-gift-brown', 'fill-gift-pink', 'fill-gift-mint', 'fill-gift-gold']

// A snowy square ringed by pines, with the group's tree in the middle, every box in the group piled under it, and a
// house for each member around them: beside the tree first, then in rows above and below, the square growing taller
// so thirty still fit with room to tap. Nothing here counts boxes or tells whose they are.
export function GroupPlaza({
  group,
  me,
  boxes,
  trees,
}: {
  group: Group
  me: string
  boxes: readonly BoxLook[]
  trees: ReadonlyMap<string, TreeDecor>
}) {
  const [plaza, width] = useWidth<HTMLDivElement>(375)
  const layout = plazaLayout(group.members.length)
  const slots = layout.houses
  const tree = width * 0.26

  return (
    <div ref={plaza} className="relative w-full overflow-hidden rounded-2xl bg-plaza-snow" style={{ aspectRatio: `1 / ${layout.tall}` }}>
      <Scenery layout={layout} />
      <div
        className="absolute left-1/2 flex w-[40%] -translate-1/2 flex-col items-center"
        style={{ top: `${layout.treeY * 100}%` }}
      >
        <HouseTree decor={BIG_TREE} size={tree} />
        {/* The pile starts where the trunk meets the snow (the drawing's last 4 of 120 units are below it). */}
        <div className="w-full" style={{ marginTop: -tree * 0.04 }}>
          <PlazaPile boxes={boxes} label="트리 아래 쌓인 선물 상자들" />
        </div>
      </div>
      {group.members.map((m, i) => {
        const mine = m.userId === me
        return (
          <Link
            key={m.userId}
            to={`/groups/${group.id}/members/${m.userId}`}
            aria-label={mine ? '내 집' : `${m.nickname}님의 집`}
            className="absolute z-10 flex min-h-11 min-w-11 -translate-1/2 flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
            style={{ left: `${slots[i].x * 100}%`, top: `${slots[i].y * 100}%` }}
          >
            <span className="flex items-end">
              <House roof={mine ? 'fill-primary' : ROOFS[i % ROOFS.length]} />
              <HouseTree decor={trees.get(m.userId) ?? EMPTY_TREE} size={13} />
            </span>
            <span className="max-w-16 truncate rounded bg-white/80 px-1 text-[10px] leading-tight text-strong">
              {mine ? '내 집' : m.nickname}
            </span>
          </Link>
        )
      })}
    </div>
  )
}

function House({ roof }: { roof: string }) {
  return (
    <svg viewBox="0 0 32 30" width="30" height="28" aria-hidden="true">
      <rect x="21" y="3" width="4" height="8" className="fill-gift-brown" />
      <rect x="5" y="13" width="22" height="16" rx="1" className="fill-gift-cream" />
      <path d="M1 15 L16 3 L31 15 Z" className={roof} />
      <path d="M2.5 14 L16 3.5 L29.5 14" className="fill-none stroke-white" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="13" y="20" width="6" height="9" rx="1" className="fill-gift-brown" />
      <rect x="7.5" y="17" width="4" height="4" className="fill-sparkle-2" />
      <rect x="20.5" y="17" width="4" height="4" className="fill-sparkle-2" />
    </svg>
  )
}

// Pines along every edge, two staggered rows deep, in plaza units: 100 across and 100 * tall down.
function pineRing(tall: number): [number, number, number][] {
  const h = 100 * tall
  const out: [number, number, number][] = []
  for (let x = 2; x <= 98; x += 8) out.push([x, 5, 9], [x + 4, 9, 7], [x, h - 1, 9])
  for (let y = 14; y <= h - 6; y += 8) out.push([3, y, 9], [97, y, 9])
  return out
}

// Bits of Christmas for the cells no house took, farthest first.
const DECOR = [Snowman, Stall, Pond, Lamp, Cane, Lamp, Cane]

// The ground, the pines, the paths round the tree and the bits of Christmas in the empty cells. Decorative.
function Scenery({ layout }: { layout: PlazaLayout }) {
  const h = 100 * layout.tall
  const cy = layout.treeY * h
  const spare = [...layout.free].reverse().slice(0, DECOR.length)
  return (
    <svg viewBox={`0 0 100 ${h}`} className="absolute inset-0 size-full" aria-hidden="true">
      <ellipse cx="50" cy={cy} rx="40" ry={h / 2 - 12} className="fill-none stroke-plaza-path" strokeWidth="5" />
      <ellipse cx="50" cy={cy} rx="28" ry="32" className="fill-none stroke-plaza-path" strokeWidth="4" />
      <ellipse cx="50" cy={cy + 6} rx="22" ry="12" className="fill-plaza-snow-shade" />
      {[
        [30, 0.3], [70, 0.34], [22, 0.6], [80, 0.64], [36, 0.86], [64, 0.9], [50, 0.2], [12, 0.44], [88, 0.46],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y * h} r="0.6" className="fill-white" />
      ))}
      {pineRing(layout.tall).map(([x, y, s], i) => (
        <Pine key={i} x={x} y={y} s={s} />
      ))}
      {spare.map((s, i) => {
        const Decor = DECOR[i]
        return <Decor key={i} x={s.x * 100} y={s.y * h + 5} />
      })}
    </svg>
  )
}

// x, y is where the trunk meets the ground; s the tree's height.
function Pine({ x, y, s }: { x: number; y: number; s: number }) {
  const w = s * 0.42
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-s * 0.05} y={-s * 0.12} width={s * 0.1} height={s * 0.12} className="fill-gift-brown" />
      <path d={`M0 ${-s} L${w} ${-s * 0.1} H${-w} Z`} className="fill-plaza-pine" />
      <path d={`M0 ${-s} L${w * 0.45} ${-s * 0.6} L0 ${-s * 0.66} L${-w * 0.45} ${-s * 0.6} Z`} className="fill-white" />
    </g>
  )
}

function Snowman({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="0.5" rx="5" ry="1.2" className="fill-black/10" />
      <circle cy="-3.5" r="4" className="fill-white stroke-plaza-snow-shade" strokeWidth="0.5" />
      <circle cy="-9.5" r="2.8" className="fill-white stroke-plaza-snow-shade" strokeWidth="0.5" />
      <path d="M-2.6 -7.6 H2.6" className="stroke-gift-red" strokeWidth="1.2" />
      <path d="M0 -9.5 L2.6 -9" className="stroke-gift-gold" strokeWidth="0.8" strokeLinecap="round" />
      <path d="M-2.2 -11.6 H2.2 V-12.4 H1.4 V-15 H-1.4 V-12.4 H-2.2 Z" className="fill-strong" />
    </g>
  )
}

function Lamp({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy="-13" r="3.5" className="fill-sparkle-1 opacity-70" />
      <path d="M0 0 V-12" className="stroke-strong" strokeWidth="0.9" />
      <rect x="-1.4" y="-14.4" width="2.8" height="3" rx="0.6" className="fill-sparkle-2 stroke-strong" strokeWidth="0.4" />
    </g>
  )
}

function Cane({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 V-6 a2 2 0 0 1 4 0" className="fill-none stroke-white" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M0 0 V-6 a2 2 0 0 1 4 0" className="fill-none stroke-gift-red" strokeWidth="1.4" strokeDasharray="1 1" />
    </g>
  )
}

function Pond({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse rx="8" ry="4.5" className="fill-plaza-ice stroke-white" strokeWidth="0.8" />
      <path d="M-4 -1 L-1 -2.2 M1 1.5 L4.5 0.2" className="stroke-white" strokeWidth="0.5" strokeLinecap="round" />
    </g>
  )
}

function Stall({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-6" y="-7" width="12" height="7" className="fill-gift-kraft" />
      <rect x="-5" y="-4.5" width="10" height="2" className="fill-gift-cream" />
      <path d="M-7.5 -7 L-6 -11 H6 L7.5 -7 Z" className="fill-gift-red" />
      <path d="M-3 -11 L-4 -7 M1 -11 L1 -7 M4.5 -11 L5 -7" className="stroke-white" strokeWidth="1.4" />
      <circle cx="-2.5" cy="-5.2" r="0.9" className="fill-gift-gold" />
      <circle cx="2.5" cy="-5.2" r="0.9" className="fill-gift-red" />
    </g>
  )
}
