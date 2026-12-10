import type { ReactNode } from 'react'
import type { TreeDecor } from './houseTree'

// The drawing is 100 wide and 120 tall; an ornament's x and y are fractions of that box.
const W = 100
const H = 120

const ORNAMENT_ART: Record<string, ReactNode> = {
  'ball-red': <circle r="4.5" className="fill-gift-red stroke-black/20" />,
  'ball-gold': <circle r="4.5" className="fill-gift-gold stroke-black/20" />,
  'ball-blue': <circle r="4.5" className="fill-plaza-ice stroke-gift-navy" />,
  bell: <path d="M-4 3 Q-4 -5 0 -5 Q4 -5 4 3 Z M-1.5 3 a1.5 1.5 0 0 0 3 0" className="fill-gift-gold stroke-black/20" />,
  candy: <path d="M1.5 6 V-2 a2.5 2.5 0 0 0 -5 0" className="fill-none stroke-gift-red" strokeWidth="2.2" strokeLinecap="round" />,
  snowflake: (
    <g strokeLinecap="round">
      <path d="M0 -5 V5 M-4.3 -2.5 L4.3 2.5 M-4.3 2.5 L4.3 -2.5" className="stroke-slate-400" strokeWidth="2.6" />
      <path d="M0 -5 V5 M-4.3 -2.5 L4.3 2.5 M-4.3 2.5 L4.3 -2.5" className="stroke-white" strokeWidth="1.4" />
    </g>
  ),
  gingerbread: (
    <path d="M0 -6 a2.2 2.2 0 1 1 0.01 0 Z M-2 -2 H2 L5 0 L2 1 L3.5 6 H1 L0 3 L-1 6 H-3.5 L-2 1 L-5 0 Z" className="fill-gift-brown" />
  ),
  light: <ellipse rx="2.2" ry="3.2" className="fill-sparkle-2" />,
}

const STAR_ART: Record<string, string> = {
  'star-gold': 'fill-gift-gold',
  'star-silver': 'fill-gift-silver',
  'star-red': 'fill-gift-red',
}

const STAR_PATH = "M50 0 L53.5 8 L62 8.5 L55.5 14 L57.5 22 L50 17.5 L42.5 22 L44.5 14 L38 8.5 L46.5 8 Z"

// A decorated tree, as a member made it. Ids this build does not know are skipped, so a newer catalog never breaks
// an older screen. Decorative: whoever places it names it.
export function HouseTree({ decor, size }: { decor: TreeDecor; size: number }) {
  // Own keys only: an id like __proto__ comes from another member's tree and must not reach React.
  const star = decor.star && Object.hasOwn(STAR_ART, decor.star) ? STAR_ART[decor.star] : undefined
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={size} height={(size * H) / W} aria-hidden="true" className="overflow-visible">
      <rect x="44" y="100" width="12" height="16" rx="2" className="fill-gift-brown" />
      <path d="M50 12 L84 54 H16 Z M50 34 L92 80 H8 Z M50 56 L98 104 H2 Z" className="fill-tree" />
      {decor.ornaments.map((o, i) =>
        Object.hasOwn(ORNAMENT_ART, o.id) ? (
          <g key={i} transform={`translate(${o.x * W} ${o.y * H})`}>
            {ORNAMENT_ART[o.id]}
          </g>
        ) : null,
      )}
      {star && <path d={STAR_PATH} className={star} />}
    </svg>
  )
}

// One ornament or star as the tree draws it, small, for the buttons that hang it. Decorative.
export function DecorPicture({ kind, id }: { kind: 'ornament' | 'star'; id: string }) {
  return kind === 'ornament' ? (
    <svg data-ornament={id} viewBox="-6 -6 12 12" width="20" height="20" aria-hidden="true">
      {ORNAMENT_ART[id]}
    </svg>
  ) : (
    <svg data-star={id} viewBox="37 -1 26 24" width="20" height="20" aria-hidden="true">
      <path d={STAR_PATH} className={STAR_ART[id]} />
    </svg>
  )
}
