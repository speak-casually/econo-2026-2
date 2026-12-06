// The public tree as one inked drawing, 300 x 400 to fill TREE's 3:4 box. Four tiers widen downward and overlap,
// so every slot in tree.ts lands on needles. Decorative: the cards on it carry the names.

// [top y, top half-width, bottom y, bottom half-width], drawn bottom tier first so upper tiers sit in front.
const TIERS: readonly [number, number, number, number][] = [
  [255, 78, 362, 150],
  [175, 50, 285, 128],
  [95, 28, 205, 98],
  [30, 0, 125, 62],
]

// A tier with a scalloped hem: one bump per 30 units of width.
function tierPath([top, tw, bottom, bw]: (typeof TIERS)[number]) {
  const bumps = Math.round((bw * 2) / 30)
  const step = (bw * 2) / bumps
  let hem = ''
  for (let i = 0; i < bumps; i++) {
    const x = 150 + bw - (i + 1) * step
    hem += ` Q${150 + bw - (i + 0.5) * step} ${bottom + 12} ${x} ${bottom}`
  }
  return `M${150 - tw} ${top} L${150 + tw} ${top} L${150 + bw} ${bottom}${hem} Z`
}

// A garland across a tier, sagging between its sides.
const garland = ([, , bottom, bw]: (typeof TIERS)[number]) =>
  `M${150 - bw * 0.78} ${bottom - 22} Q150 ${bottom + 2} ${150 + bw * 0.78} ${bottom - 30}`

export function TreeArt() {
  return (
    <svg viewBox="0 0 300 400" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
      <ellipse cx="150" cy="384" rx="120" ry="12" className="fill-white stroke-ink" strokeWidth="3" />
      <rect x="132" y="350" width="36" height="36" rx="4" className="fill-gift-brown stroke-ink" strokeWidth="3" />
      {TIERS.map((t) => (
        <g key={t[0]}>
          <path d={tierPath(t)} className="fill-tree stroke-ink" strokeWidth="3" strokeLinejoin="round" />
          {t[1] > 0 && (
            <path d={garland(t)} className="fill-none stroke-foil" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 9" />
          )}
        </g>
      ))}
      <path
        d="M150 4 L157 20 L174 21 L161 32 L165 49 L150 40 L135 49 L139 32 L126 21 L143 20 Z"
        className="fill-foil stroke-ink"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  )
}
