import * as A from '../../design/art'

// The group home map: a forest village around a plaza, one house per member. Houses stand in rings around the plaza
// that fill from the inside out, so a bigger group grows a ring at a time and stays close together. The rings are only
// how the spots are found: nothing on the ground draws them, and each house stands a little off its ring. A place never moves when the group
// grows: the spots are fixed, and only how many of them hold a house changes. A spot with no house yet holds
// something to look at, which makes way for the next house.
// A house shows at most two box drawings in front; how many gifts anyone got is never written anywhere.

export type Villager = {
  nickname: string
  isMe: boolean
  sentByMe: boolean
  href: string
  boxes: { box: string; ribbon: string }[]
}

type Pt = [number, number]
type Box = [number, number, number, number]
type Plot = { x: number; y: number; box: Box }
type Tree = { x: number; y: number; h: number; pal: 'near' | 'mid' | 'shrub' }

export type Layout = {
  W: number
  H: number
  cx: number
  cy: number
  roads: Pt[][]
  // How many rings are in use.
  rings: number
  pond: { x: number; y: number; rx: number; ry: number }
  // One per house in member order.
  houses: Plot[]
  // Where the next house goes.
  lot: Plot
  // Spots on the lanes in use that have no house yet.
  free: Plot[]
  trees: Tree[]
  clearing: string
  stage: 1 | 2
}

const ROOFS = ['#9e2a2b', '#1f5c44', '#2b5b84', '#c68b39', '#7a2e46', '#264653', '#8c3b4a']
const ROAD_ANG = [-1.92, 0.35, 2.44]
const MY_WALL = /(<rect x="20" y="44" width="60" height="38" fill=")[^"]+/

const fx = (n: number) => Math.round(n * 10) / 10
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

// Everything below up to layout() is in units from the plaza, so it is the same for a group of any size.
const PLAZA: Box = [-60, -126, 60, 40]
const POND = { x: 205, y: -176, rx: 62, ry: 34 }
const POND_BOX: Box = [POND.x - POND.rx - 8, POND.y - POND.ry - 8, POND.x + POND.rx + 8, POND.y + POND.ry + 8]
// Wide enough for the empty lot's long name tag beside a house.
const PLOT = { hw: 53, up: 62, down: 30 }
const lane = (k: number) => ({ rx: 150 + k * 124, ry: 142 + k * 98 })
// The lanes sit a little above the plaza's foot, where its tall tree needs the room.
const LANE_Y = -14

// A road leaves the plaza and winds a little on its way out.
const roadAt = (i: number, d: number): Pt => {
  const a = ROAD_ANG[i] + 0.13 * Math.sin(d / 130 + i * 2)
  return [Math.cos(a) * d * 1.12, Math.sin(a) * d * 0.86]
}
const road = (i: number, to: number): Pt[] => Array.from({ length: Math.ceil((to - 44) / 12) }, (_, k) => roadAt(i, 44 + k * 12))

const boxAt = (x: number, y: number): Box => [x - PLOT.hw, y - PLOT.up, x + PLOT.hw, y + PLOT.down]

// The spots of lane k: as many as fit along it clear of the roads, the pond and the spots further in, in the order
// they fill, each as far as it can be from those before it, so a lane with few houses has them all around.
function laneSpots(k: number, inner: Plot[], roads: Pt[]): Plot[] {
  const { rx, ry } = lane(k), spots: Plot[] = []
  for (let i = 0; i < 360; i++) {
    const a = ((i + k * 47) / 360) * 6.283, off = 1 + (A.rng(90 + k * 400 + i)() - 0.5) * (k ? 0.16 / (k + 1) : 0)
    const x = fx(Math.cos(a) * rx * off), y = fx(LANE_Y + Math.sin(a) * ry * off), box = boxAt(x, y)
    if (hit(box, PLAZA) || hit(box, POND_BOX) || [...inner, ...spots].some((p) => hit(box, p.box))) continue
    if (roads.some(([u, v]) => u > box[0] + 2 && u < box[2] - 2 && v > box[1] + 8 && v < box[3] + 8)) continue
    spots.push({ x, y, box })
  }
  const order: Plot[] = []
  const apart = (p: Plot) => Math.min(...order.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))
  while (spots.length) {
    const next = order.length ? spots.reduce((a, b) => (apart(b) > apart(a) + 0.01 ? b : a)) : spots[0]
    order.push(...spots.splice(spots.indexOf(next), 1))
  }
  return order
}

// Lanes are worked out once, as far out as any group on this page has needed.
const lanes: Plot[][] = []
const lanesFor = (count: number): Plot[][] => {
  for (let k = 0; ; k++) {
    if (lanes.slice(0, k).reduce((s, l) => s + l.length, 0) >= count) return lanes.slice(0, k)
    lanes[k] ??= laneSpots(k, lanes.slice(0, k).flat(), [0, 1, 2].flatMap((i) => road(i, lane(k).rx + 200)))
  }
}

// How much forest the map shows around the clearing.
export const FOREST = 150

// Geometry for n houses and the empty lot beside them.
export function layout(n: number): Layout {
  const used = lanesFor(n + 1), spots = used.flat()
  const last = lane(used.length - 1), rx = last.rx + 104, ry = last.ry + 88
  const W = Math.round(2 * (rx + FOREST)), H = Math.round(2 * (ry + FOREST) + 30), cx = W / 2, cy = H / 2 + 10
  const roads = [0, 1, 2].map((i) => road(i, Math.hypot(W, H) / 1.6))
  const at = (p: Plot): Plot => ({ x: p.x + cx, y: p.y + cy, box: [p.box[0] + cx, p.box[1] + cy, p.box[2] + cx, p.box[3] + cy] })
  const edge = (th: number) => 1 + 0.04 * Math.sin(5 * th + 1) + 0.03 * Math.sin(9 * th + 4)
  const trees: Tree[] = []
  const roadPts = roads.flat()
  const nearRoad = (x: number, y: number, d: number) => roadPts.some((p) => Math.hypot(p[0] - x, p[1] - y) < d)
  // One tree at most per cell of a grid fixed to the plaza, each cell with its own luck: cells near the houses grow a
  // shrub now and then, cells past the clearing the forest.
  const nx = Math.ceil(W / 84) + 1, ny = Math.ceil(H / 84) + 2
  for (let j = -ny; j <= ny; j++) {
    for (let i = -nx; i <= nx; i++) {
      const r = A.rng(7000 + i * 131 + j * 7919)
      const x = i * 42 + (r() - 0.5) * 26, y = j * 42 + (r() - 0.5) * 22
      const depth = Math.hypot(x / rx, (y - LANE_Y) / ry) - edge(Math.atan2((y - LANE_Y) / ry, x / rx))
      if (depth < 0.03) {
        const own: Box = [x - 12, y - 40, x + 12, y]
        if (depth > -0.04 || r() > 0.5 || nearRoad(x, y, 26) || hit(own, PLAZA) || hit(own, POND_BOX) || spots.some((p) => hit(own, p.box))) continue
        trees.push({ x: x + cx, y: y + cy, h: 32 + r() * 14, pal: 'shrub' })
      } else {
        if (r() > Math.min(0.95, 0.5 + depth * 2.4) || nearRoad(x, y, 24) || hit([x - 26, y - 70, x + 26, y], POND_BOX) || spots.some((p) => Math.abs(p.x - x) < 44 && y - p.y > -6 && y - p.y < 58)) continue
        trees.push({ x: x + cx, y: y + cy, h: 40 + Math.min(1, depth / 0.6) * 70 + r() * 14, pal: depth < 0.22 ? 'near' : 'mid' })
      }
    }
  }
  const clearing =
    Array.from({ length: 80 }, (_, i) => {
      const th = (i / 80) * 6.283
      return `${i ? 'L' : 'M'}${fx(cx + Math.cos(th) * rx * edge(th))} ${fx(cy + LANE_Y + Math.sin(th) * ry * edge(th))}`
    }).join('') + 'Z'
  return {
    W, H, cx, cy, clearing, trees,
    roads: roads.map((c) => c.map(([x, y]): Pt => [x + cx, y + cy])),
    rings: used.length,
    pond: { ...POND, x: POND.x + cx, y: POND.y + cy },
    houses: spots.slice(0, n).map(at),
    lot: at(spots[n]),
    free: spots.slice(n + 1).map(at),
    stage: n > 9 ? 2 : 1,
  }
}

// What stands on a spot with no house yet. Drawn from the card fronts and the
// stickers, so it is all one hand. Never a gift box: that would read as a gift someone got.
// Art of 120 units is scaled to fit and stands on (x, y).
const stand = (art: string, x: number, y: number, s: number, foot: number) =>
  `<g transform="translate(${fx(x - 60 * s)} ${fx(y - foot * s)}) scale(${s})">${art}</g>`
const PROPS: ((x: number, y: number) => string)[] = [
  (x, y) => stand(`<g filter="url(#crayon)">${A.motifArt('snowman', '#c63428')}</g>`, x, y, 0.5, 118),
  (x, y) => stand(`<g filter="url(#crayon)">${A.motifArt('sled', '#c63428')}</g>`, x, y, 0.5, 106),
  (x, y) =>
    ([[-34, 0], [-2, 1]] as const)
      .map(([dx, flip]) => `<g transform="translate(${fx(x + dx + flip * 36)} ${fx(y - 40)}) scale(${flip ? -1 : 1} 1.1)">${A.sticker('candy').replace('<svg ', '<svg width="36" height="36" ')}</g>`)
      .join(''),
]

const star = (x: number, y: number, s = 1) =>
  `<path transform="translate(${fx(x)} ${fx(y)}) scale(${s})" d="M0 -10l3 6.5 7 .8-5.2 4.7 1.5 7L0 5.5-6.3 9l1.5-7L-10 -2.7l7-.8z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1"/>`

const blob = (x: number, y: number, rx: number, ry: number, k: number) =>
  Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * 6.283, w = 1 + 0.08 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 7 + k * 2)
    return `${i ? 'L' : 'M'}${fx(x + Math.cos(a) * rx * w)} ${fx(y + Math.sin(a) * ry * w)}`
  }).join('') + 'Z'

// A number from a member's address and a spot, the same on every visit.
const luck = (key: string, spot = 0): number => {
  let h = 2166136261 ^ Math.imul(spot + 1, 40503)
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}

// Who lives on which spot, spot 0 being the closest to the plaza. Every member sees the same village, so this looks
// only at who is in the group: not at who is looking, and never at who joined when (in an all-manito group that names
// the manito senders, see fetchGroup). Spots are dealt from the outermost in, each to whoever has the most luck there,
// so a newcomer makes only a few others move.
export function settle(ms: Villager[]): Villager[] {
  const left = [...ms], out: Villager[] = []
  for (let spot = ms.length - 1; spot >= 0; spot--) {
    const next = left.reduce((a, b) => (luck(b.href, spot) > luck(a.href, spot) ? b : a))
    out.unshift(...left.splice(left.indexOf(next), 1))
  }
  return out
}

// Houses and name tags carry data-go (the house's address); the empty lot carries data-lot. The lot is drawn only
// while people can still be invited.
export function villageMap(ms: Villager[], lot: boolean): { svg: string; W: number; cx: number; cy: number; mine: { x: number; y: number } | null; rings: number; stage: 1 | 2 } {
  const V = layout(ms.length)
  const roadD = V.roads.map((c) => `M${c.map((p) => `${fx(p[0])} ${fx(p[1])}`).join('L')}`).join('')
  const { pond: pd } = V
  const pz = { x: V.cx, y: V.cy }
  const ground = `<rect width="${V.W}" height="${V.H}" fill="#0f1a2c"/>
      <g filter="url(#crayon)"><path d="${V.clearing}" fill="#8696ae"/><path d="${V.clearing}" fill="#a4b3c8" transform="translate(${fx(V.cx * 0.12)} ${fx(V.cy * 0.12)}) scale(.88)" opacity=".7"/></g>
      <g filter="url(#crayon)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${roadD}" stroke="#c9d4e2" stroke-width="30"/><path d="${roadD}" stroke="#eef3f8" stroke-width="16" opacity=".85"/><path d="${roadD}" stroke="#a9b7ca" stroke-width="3" stroke-dasharray="1 11"/></g>
      <g filter="url(#crayon)"><path d="${blob(pd.x, pd.y, pd.rx + 7, pd.ry + 6, 2)}" fill="#e6edf5"/><path d="${blob(pd.x, pd.y, pd.rx, pd.ry, 2)}" fill="#2f5878"/>
        <path d="M${fx(pd.x - pd.rx * 0.5)} ${fx(pd.y - pd.ry * 0.2)}l${fx(pd.rx * 0.35)} ${fx(-pd.ry * 0.25)}M${fx(pd.x + pd.rx * 0.1)} ${fx(pd.y + pd.ry * 0.3)}l${fx(pd.rx * 0.3)} ${fx(-pd.ry * 0.2)}" stroke="#bcd6ea" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>
      <ellipse cx="${fx(pz.x)}" cy="${fx(pz.y)}" rx="120" ry="80" fill="url(#glow)"/>
      <g filter="url(#crayon)"><ellipse cx="${fx(pz.x)}" cy="${fx(pz.y + 4)}" rx="56" ry="36" fill="#cdd7e4"/></g>`
  // A handful of drawn trees reused with <use>: hundreds of unique trees made the map svg about 2 MB.
  const kinds: Record<string, [number, number, number, number]> = { near: [3, 0.56, 3, 0.4], mid: [3, 0.56, 3, 0.4], shrub: [3, 0.6, 2, 0.45] }
  const defs = Object.entries(kinds)
    .map(([k, [n, w, tiers, density]]) =>
      Array.from(
        { length: n },
        (_, v) =>
          `<g id="vt-${k}${v}">${A.tree({ seed: 700 + v * 17 + k.length * 101, cx: 50, top: 0, h: 100, w: 100 * w, tiers, pal: k === 'mid' ? 'mid' : 'near', snow: 0.85, density })}</g>`,
      ).join(''),
    )
    .join('')
  const use = (k: string, i: number, x: number, y: number, h: number) => {
    const s = h / 100, flip = i % 2 ? -1 : 1
    return `<use href="#vt-${k}${i % 3}" transform="translate(${fx(x - 50 * s * flip)} ${fx(y - 100 * s)}) scale(${fx(s * flip * 100) / 100} ${fx(s * 100) / 100})"/>`
  }
  const objs: { y: number; tree?: string; svg?: string }[] = []
  V.trees.forEach((t, i) => objs.push({ y: t.y, tree: use(t.pal, (i * 7) % 6, t.x, t.y, t.h) }))
  // The same thing on the same spot whatever the group's size.
  V.free.forEach(({ x, y }, i) => objs.push({ y, svg: PROPS[(ms.length + i) % PROPS.length](x, y) }))
  objs.push({
    y: pz.y + 6,
    tree: A.tree({ seed: 33, cx: pz.x, top: pz.y - 118, h: 124, w: 92, tiers: 4, snow: 0.6, density: 0.8 }),
    svg:
      ([[-16, -58, '#c63428'], [18, -40, '#f2c46d'], [-24, -20, '#3a7ca5'], [22, -10, '#c63428'], [-4, -84, '#f2c46d']] as const)
        .map(([dx, dy, c]) => `<circle cx="${fx(pz.x + dx)}" cy="${fx(pz.y + dy)}" r="3.5" fill="${c}"/>`)
        .join('') + star(pz.x, pz.y - 104, 1.2),
  })
  const tags: { x: number; y: number; text: string; lot?: boolean; dot?: boolean; me?: boolean; hit: string }[] = []
  if (lot) {
    const { x, y } = V.lot
    objs.push({ y, svg: `<g class="vlot" data-lot role="button" tabindex="0" aria-label="빈 땅, 초대하기"><rect x="${fx(x - 36)}" y="${fx(y - 46)}" width="72" height="46" rx="12" fill="rgb(255 255 255 / .12)" stroke="#eef3f8" stroke-width="2" stroke-dasharray="6 5"/><path d="M${fx(x)} ${fx(y - 32)}v18M${fx(x - 9)} ${fx(y - 23)}h18" stroke="#eef3f8" stroke-width="2.5" stroke-linecap="round"/></g>` })
    tags.push({ x, y, text: '빈 땅 · 초대하기', lot: true, hit: 'data-lot' })
  }
  const homes = settle(ms)
  V.houses.forEach(({ x, y }, k) => {
    const m = homes[k]
    // The look goes with the member, so a house that moves is still known.
    const own = luck(m.href)
    const go = `data-go="${A.esc(m.href)}"`
    let house = A.house(own % 997, ROOFS[own % ROOFS.length]).replace('<svg ', `<svg x="${fx(x - 36)}" y="${fx(y - 60)}" width="72" height="66" `)
    if (m.isMe) house = house.replace(MY_WALL, '$1#eadfc6') + star(x, y - 58, 1)
    const gifts = m.boxes
      .slice(0, 2)
      .map((b, i) => A.gift(b.box, b.ribbon, 26, k * 5 + i).replace('<svg ', `<svg x="${fx(x - 38 + i * 18)}" y="${fx(y - 20 + i * 3)}" `))
      .join('')
    const label = `${m.nickname}의 집${m.isMe ? ' (내 집)' : ''}${m.sentByMe ? ', 내가 선물을 놓은 집' : ''}`
    objs.push({ y, svg: `<a class="vhouse" href="${A.esc(m.href)}" ${go} aria-label="${A.esc(label)}"><rect x="${fx(x - 40)}" y="${fx(y - 62)}" width="80" height="70" fill="transparent"/>${house}${gifts}</a>` })
    const name = [...m.nickname]
    tags.push({ x, y, text: m.isMe ? '내 집' : name.length > 6 ? name.slice(0, 5).join('') + '…' : m.nickname, dot: m.sentByMe, me: m.isMe, hit: go })
  })
  objs.sort((a, b) => a.y - b.y)
  // Trees go into crayon-filtered runs; houses already carry their own filter.
  let body = '', run = ''
  const flush = () => {
    if (run) body += `<g filter="url(#crayon)">${run}</g>`
    run = ''
  }
  objs.forEach((o) => {
    if (o.tree) run += o.tree
    if (o.svg) {
      flush()
      body += o.svg
    }
  })
  flush()
  const tagSvg = tags
    .map((t) => {
      const w = [...t.text].length * 12 + 18 + (t.dot ? 12 : 0), x0 = t.x - w / 2, y0 = t.y + 6
      return `<g class="vtag${t.lot ? ' lot' : ''}${t.me ? ' me' : ''}" ${t.hit} aria-hidden="true"><rect x="${fx(x0)}" y="${fx(y0)}" width="${w}" height="22" rx="11"/>${t.dot ? `<circle cx="${fx(x0 + 13)}" cy="${fx(y0 + 11)}" r="3.5" fill="var(--accent)"/>` : ''}<text x="${fx(t.x + (t.dot ? 6 : 0))}" y="${fx(y0 + 16)}" text-anchor="middle">${A.esc(t.text)}</text></g>`
    })
    .join('')
  return {
    svg: `<svg width="${V.W}" height="${V.H}" viewBox="0 0 ${V.W} ${V.H}"><defs>${defs}</defs>${ground}${body}${tagSvg}</svg>`,
    W: V.W,
    cx: V.cx,
    cy: V.cy,
    mine: V.houses[homes.findIndex((m) => m.isMe)] ?? null,
    rings: V.rings,
    stage: V.stage,
  }
}

// The member's own house, lit, for the empty state.
export const soloHouse = (): string => A.house(5, ROOFS[0]).replace(MY_WALL, '$1#eadfc6')

export const ROOM = { w: 390, h: 360 }

// Rows of four full-size boxes fit under the tree up to 28 of them. A fuller house gets more and smaller boxes to a row.
const roomRow = (n: number) => [4, 5, 6, 7].find((row) => n <= row * 7) ?? Math.max(8, Math.ceil(n / 13))

// Where each of n boxes sits under the tree, as the top-left corner and side of a square in the room's own units.
// k is the box's place in the list given; the spots come back row first, so drawing them in order puts the front
// row on top.
export function roomSpots(n: number): { k: number; x: number; y: number; size: number }[] {
  const perRow = roomRow(n), s = 4 / perRow, size = fx(64 * s)
  return Array.from({ length: n }, (_, k) => {
    const row = Math.floor(k / perRow)
    const inRow = Math.min(perRow, n - row * perRow)
    // Odd rows shift left: to the right a full row would leave the picture.
    const mid = 252 + ((k % perRow) - (inRow - 1) / 2) * 62 * s - (row % 2) * 31 * s
    return { k, row, x: fx(mid - size / 2), y: fx(322 - size - row * 26 * s), size }
  })
    .sort((a, b) => b.row - a.row)
    .map(({ k, x, y, size }) => ({ k, x, y, size }))
}

// Inside a house: the window, the tree and the floor that n boxes stand on. The boxes themselves are drawn over it
// at roomSpots, by the gift unit's GiftBoxArt. Nothing here counts the boxes.
export function room(n: number): string {
  const rows = Math.ceil(((Math.ceil(n / roomRow(n)) || 0) * 4) / roomRow(n))
  return `<svg viewBox="0 0 ${ROOM.w} ${ROOM.h}">
    <rect x="40" y="40" width="120" height="120" rx="6" fill="#0d1628" stroke="#6b4a33" stroke-width="8"/>
    <g clip-path="inset(0)"><svg x="44" y="44" width="112" height="112" viewBox="0 0 112 112">${A.forest({ seed: 4, W: 112, G: 100, rows: [['far', 4, 50], ['mid', 3, 70]] })}<circle cx="86" cy="22" r="8" fill="#f6e7b8"/></svg></g>
    <path d="M100 40V160M40 100H160" stroke="#6b4a33" stroke-width="5"/>
    <path d="M36 160H164" stroke="#eef3f8" stroke-width="6" stroke-linecap="round" filter="url(#crayon)"/>
    <ellipse cx="290" cy="170" rx="120" ry="140" fill="url(#glow)"/>
    ${A.treeFine({ seed: 33, cx: 290, top: 40, h: 220, w: 170, tiers: 4, density: 1, snow: 0.35, trunkLength: 42 })}
    ${([[260, 110, '#c63428'], [312, 140, '#f2c46d'], [272, 186, '#3a7ca5'], [320, 214, '#f2c46d'], [250, 230, '#c63428']] as const).map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`).join('')}
    <path d="M290 30l4 9 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#f6cf7a"/>
    <ellipse cx="200" cy="${318 - (rows > 1 ? (rows - 1) * 13 : 0)}" rx="170" ry="${16 + (rows > 1 ? (rows - 1) * 13 : 0)}" fill="#2a1a12" opacity=".5"/>
  </svg>`
}
