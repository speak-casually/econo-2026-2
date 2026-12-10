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

// Bottom tier first so each upper tier overlaps the one below, each with a scalloped hem.
const TIERS = [
  'M50 56 L98 104 Q92 110 86 104 Q80 110 74 104 Q68 110 62 104 Q56 110 50 104 Q44 110 38 104 Q32 110 26 104 Q20 110 14 104 Q8 110 2 104 Z',
  'M50 34 L92 80 Q85 86 78 80 Q71 86 64 80 Q57 86 50 80 Q43 86 36 80 Q29 86 22 80 Q15 86 8 80 Z',
  'M50 12 L84 54 Q78.3 60 72.7 54 Q67 60 61.3 54 Q55.7 60 50 54 Q44.3 60 38.7 54 Q33 60 27.3 54 Q21.7 60 16 54 Z',
]

const STAR_PATH = "M50 0 L53.5 8 L62 8.5 L55.5 14 L57.5 22 L50 17.5 L42.5 22 L44.5 14 L38 8.5 L46.5 8 Z"

// A decorated tree, as a member made it. Ids this build does not know are skipped, so a newer catalog never breaks
// an older screen. Decorative: whoever places it names it.
export function HouseTree({ decor, size }: { decor: TreeDecor; size: number }) {
  // Own keys only: an id like __proto__ comes from another member's tree and must not reach React.
  const star = decor.star && Object.hasOwn(STAR_ART, decor.star) ? STAR_ART[decor.star] : undefined
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={size} height={(size * H) / W} aria-hidden="true" className="overflow-visible">
      <ellipse cx="50" cy="116" rx="34" ry="4" className="fill-white stroke-ink" strokeWidth="2" />
      <rect x="44" y="100" width="12" height="16" rx="2" className="fill-gift-brown stroke-ink" strokeWidth="2" />
      {TIERS.map((d) => (
        <path key={d} d={d} className="fill-tree stroke-ink" strokeWidth="2" strokeLinejoin="round" />
      ))}
      {decor.ornaments.map((o, i) =>
        Object.hasOwn(ORNAMENT_ART, o.id) ? (
          <g key={i} transform={`translate(${o.x * W} ${o.y * H})`}>
            {ORNAMENT_ART[o.id]}
          </g>
        ) : null,
      )}
      {star && <path d={STAR_PATH} className={`${star} stroke-ink`} strokeWidth="1.5" strokeLinejoin="round" />}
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
