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
  // How many rings are in use.
  rings: number
  // One per house in member order.
  houses: Plot[]
  // Where the next house goes.
  lot: Plot
  // Spots on the lanes in use that have no house yet.
  free: Plot[]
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

// How far the clearing goes, from the plaza, with this many rings.
const reach = (rings: number) => {
  const last = lane(rings - 1)
  return { rx: last.rx + 104, ry: last.ry + 88 }
}

// How much forest the map shows around the clearing.
export const FOREST = 150

// Geometry for n houses and the empty lot beside them.
export function layout(n: number): Layout {
  const used = lanesFor(n + 1), spots = used.flat()
  const { rx, ry } = reach(used.length)
  const W = Math.round(2 * (rx + FOREST)), H = Math.round(2 * (ry + FOREST) + 30), cx = W / 2, cy = H / 2 + 10
  const at = (p: Plot): Plot => ({ x: p.x + cx, y: p.y + cy, box: [p.box[0] + cx, p.box[1] + cy, p.box[2] + cx, p.box[3] + cy] })
  return {
    W, H, cx, cy,
    rings: used.length,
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

// The ground, the roads and every tree: the same for all groups of one ring count, so it is an image made beforehand
// (scripts/tree-images.mjs) and the app never draws it. Run the script again after changing anything this reads.
export const LAND = {
  evening: { floor: '#0f1a2c', rim: '#8696ae', snow: '#a4b3c8' },
  // The Toss build's morning (design/light.css).
  day: { floor: '#b9cddd', rim: '#d3e0ec', snow: '#f1f6fb' },
}
export function villageLand(n: number, land = LAND.evening): { svg: string; W: number; H: number; rings: number } {
  const { W, H, cx, cy, rings } = layout(n)
  const spots = lanesFor(n + 1).flat(), { rx, ry } = reach(rings)
  const roads = [0, 1, 2].map((i) => road(i, Math.hypot(W, H) / 1.6))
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
  const roadD = roads.map((c) => `M${c.map((p) => `${fx(p[0] + cx)} ${fx(p[1] + cy)}`).join('L')}`).join('')
  const pd = { ...POND, x: POND.x + cx, y: POND.y + cy }, pz = { x: cx, y: cy }
  const ground = `<rect width="${W}" height="${H}" fill="${land.floor}"/>
      <g><path d="${clearing}" fill="${land.rim}"/><path d="${clearing}" fill="${land.snow}" transform="translate(${fx(cx * 0.12)} ${fx(cy * 0.12)}) scale(.88)" opacity=".7"/></g>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${roadD}" stroke="#c9d4e2" stroke-width="30"/><path d="${roadD}" stroke="#eef3f8" stroke-width="16" opacity=".85"/><path d="${roadD}" stroke="#a9b7ca" stroke-width="3" stroke-dasharray="1 11"/></g>
      <g><path d="${blob(pd.x, pd.y, pd.rx + 7, pd.ry + 6, 2)}" fill="#e6edf5"/><path d="${blob(pd.x, pd.y, pd.rx, pd.ry, 2)}" fill="#2f5878"/>
        <path d="M${fx(pd.x - pd.rx * 0.5)} ${fx(pd.y - pd.ry * 0.2)}l${fx(pd.rx * 0.35)} ${fx(-pd.ry * 0.25)}M${fx(pd.x + pd.rx * 0.1)} ${fx(pd.y + pd.ry * 0.3)}l${fx(pd.rx * 0.3)} ${fx(-pd.ry * 0.2)}" stroke="#bcd6ea" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>
      <ellipse cx="${fx(pz.x)}" cy="${fx(pz.y)}" rx="120" ry="80" fill="url(#glow)"/>
      <g><ellipse cx="${fx(pz.x)}" cy="${fx(pz.y + 4)}" rx="56" ry="36" fill="#cdd7e4"/></g>`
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
  const grown = trees.map((t, i) => ({ y: t.y, tree: use(t.pal, (i * 7) % 6, t.x, t.y, t.h) }))
  grown.push({ y: pz.y + 6, tree: A.tree({ seed: 33, cx: pz.x, top: pz.y - 118, h: 124, w: 92, tiers: 4, snow: 0.6, density: 0.8 }) })
  grown.sort((a, b) => a.y - b.y)
  const baubles = ([[-16, -58, '#c63428'], [18, -40, '#f2c46d'], [-24, -20, '#3a7ca5'], [22, -10, '#c63428'], [-4, -84, '#f2c46d']] as const)
    .map(([dx, dy, c]) => `<circle cx="${fx(pz.x + dx)}" cy="${fx(pz.y + dy)}" r="3.5" fill="${c}"/>`)
    .join('')
  // One crayon over it all. No tree reaches over a house in front of it, so the houses can be drawn on top.
  return { svg: `<defs>${defs}</defs><g filter="url(#crayon)">${ground}${grown.map((t) => t.tree).join('')}</g>${baubles}${star(pz.x, pz.y - 104, 1.2)}`, W, H, rings }
}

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

// What stands on the land (villageLand), in two layers of its size. picture: the houses and all that stands still, to be
// painted once (see Painted). svg: what is tapped and the names, over it. Houses and name tags carry data-go (the house's address); the empty lot carries
// data-lot. The lot is drawn only while people can still be invited.
export function villageMap(ms: Villager[], lot: boolean): { picture: string; svg: string; H: number; W: number; cx: number; cy: number; mine: { x: number; y: number } | null; rings: number; stage: 1 | 2 } {
  const V = layout(ms.length)
  const objs: { y: number; svg: string }[] = []
  // The same thing on the same spot whatever the group's size.
  V.free.forEach(({ x, y }, i) => objs.push({ y, svg: PROPS[(ms.length + i) % PROPS.length](x, y) }))
  const taps: { y: number; svg: string }[] = []
  const tags: { x: number; y: number; text: string; lot?: boolean; dot?: boolean; me?: boolean; hit: string }[] = []
  if (lot) {
    const { x, y } = V.lot
    taps.push({ y, svg: `<g class="vlot" data-lot role="button" tabindex="0" aria-label="빈 땅, 초대하기"><rect x="${fx(x - 36)}" y="${fx(y - 46)}" width="72" height="46" rx="12" fill="rgb(255 255 255 / .12)" stroke="#eef3f8" stroke-width="2" stroke-dasharray="6 5"/><path d="M${fx(x)} ${fx(y - 32)}v18M${fx(x - 9)} ${fx(y - 23)}h18" stroke="#eef3f8" stroke-width="2.5" stroke-linecap="round"/></g>` })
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
    objs.push({ y, svg: house + gifts })
    taps.push({ y, svg: `<a class="vhouse" href="${A.esc(m.href)}" ${go} aria-label="${A.esc(label)}"><rect x="${fx(x - 40)}" y="${fx(y - 62)}" width="80" height="70" rx="12" fill="transparent"/></a>` })
    const name = [...m.nickname]
    tags.push({ x, y, text: m.isMe ? '내 집' : name.length > 6 ? name.slice(0, 5).join('') + '…' : m.nickname, dot: m.sentByMe, me: m.isMe, hit: go })
  })
  objs.sort((a, b) => a.y - b.y)
  // From the top down: the order of Tab and of a screen reader.
  taps.sort((a, b) => a.y - b.y)
  const tagSvg = tags
    .map((t) => {
      const w = [...t.text].length * 12 + 18 + (t.dot ? 12 : 0), x0 = t.x - w / 2, y0 = t.y + 6
      return `<g class="vtag${t.lot ? ' lot' : ''}${t.me ? ' me' : ''}" ${t.hit} aria-hidden="true"><rect x="${fx(x0)}" y="${fx(y0)}" width="${w}" height="22" rx="11"/>${t.dot ? `<circle cx="${fx(x0 + 13)}" cy="${fx(y0 + 11)}" r="3.5" fill="var(--accent)"/>` : ''}<text x="${fx(t.x + (t.dot ? 6 : 0))}" y="${fx(y0 + 16)}" text-anchor="middle">${A.esc(t.text)}</text></g>`
    })
    .join('')
  return {
    picture: objs.map((o) => o.svg).join(''),
    svg: `<svg width="${V.W}" height="${V.H}" viewBox="0 0 ${V.W} ${V.H}">${taps.map((t) => t.svg).join('')}${tagSvg}</svg>`,
    W: V.W,
    H: V.H,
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

// Up to this many boxes sit under the tree. The rest ride in the sleigh beside it, where only the top of the load
// shows above its side, so a full house never buries the tree and the count stays hidden.
export const ROOM_PILE_MAX = 10

// cx and bottom: where a box's body meets the floor, in the room's own units. tilt in degrees. depth: 0 back row,
// 1 boxes resting on it, 2 front row; the deeper a box, the earlier it is drawn.
type Spot = { cx: number; bottom: number; size: number; tilt: number; depth: number }
const spot = (cx: number, bottom: number, size: number, tilt: number, depth = 0): Spot => ({ cx, bottom, size, tilt, depth })

// A loose, hand-stacked pile, in the order boxes fill it: the front first, then the row behind, then on top.
const PILE: readonly Spot[] = [
  spot(262, 326, 64, -3, 2),
  spot(322, 324, 58, 2, 2),
  spot(292, 298, 60, 3),
  spot(362, 325, 46, -6, 2),
  spot(238, 301, 52, -5),
  spot(346, 300, 52, -2),
  spot(212, 324, 52, 6, 2),
  spot(270, 264, 44, 9, 1),
  spot(326, 261, 44, -7, 1),
  spot(214, 300, 42, -9),
]

// The load the sleigh shows, from a few boxes to many, each listed back to front. The stages, not the boxes, decide
// how full it looks: past a few, one more box changes nothing.
const SLEIGH_LOADS: readonly (readonly Spot[])[] = [
  [spot(150, 276, 42, -6), spot(190, 272, 44, 5)],
  [spot(124, 270, 40, -8), spot(158, 268, 46, 5), spot(196, 262, 44, -4), spot(140, 248, 34, 10), spot(178, 244, 38, -7), spot(208, 236, 32, 6)],
  [
    spot(120, 268, 40, -10), spot(154, 266, 46, 5), spot(192, 260, 46, -4), spot(214, 246, 36, 8), spot(136, 244, 38, 12),
    spot(172, 240, 42, -6), spot(204, 228, 38, 4), spot(152, 222, 34, -9), spot(186, 212, 34, 7), spot(168, 196, 28, -3),
  ],
]
const sleighLoad = (over: number) => SLEIGH_LOADS[over <= 4 ? 0 : over <= 20 ? 1 : 2]

// The sleigh is drawn around x = 160 and stands this far left of that, clear of the pile under the tree.
const SLEIGH_DX = -34

// The box art's body ends this far down its square.
const BOX_FOOT = 0.93

// A box as drawn: k is its place in the list given, x and y the top-left corner of its square.
export type RoomBox = { k: number; x: number; y: number; size: number; tilt: number }
const placed = (k: number, s: Spot): RoomBox => ({ k, x: fx(s.cx - s.size / 2), y: fx(s.bottom - BOX_FOOT * s.size), size: s.size, tilt: s.tilt })

// Where n boxes go, each list in drawing order. sleigh is null until the pile under the tree is full; it holds only
// the boxes whose tops show, the first of those that did not fit under the tree.
export function roomLayout(n: number): { pile: RoomBox[]; sleigh: RoomBox[] | null } {
  const inPile = Math.min(n, ROOM_PILE_MAX)
  const pile = PILE.slice(0, inPile)
    .map((s, k) => ({ s, k }))
    .sort((a, b) => a.s.depth - b.s.depth)
    .map(({ s, k }) => placed(k, s))
  const over = n - inPile
  const sleigh = over ? sleighLoad(over).slice(0, over).map((s, i) => placed(ROOM_PILE_MAX + i, { ...s, cx: s.cx + SLEIGH_DX })) : null
  return { pile, sleigh }
}

// Where the sleigh stands, as the area a tap on it covers once the boxes can be opened.
export const SLEIGH_AREA = { x: 58 + SLEIGH_DX, y: 190, w: 196, h: 134 }

const pineSprig = Array.from({ length: 9 }, (_, i) => {
  const a = -2.4 + i * 0.42
  return `<path d="M214 272l${fx(Math.cos(a) * 20)} ${fx(Math.sin(a) * 14)}"/>`
}).join('')

// The sleigh's far side and seat rail, behind its load. Part of the room picture.
const sleighBack = `<g filter="url(#crayon)" transform="translate(${SLEIGH_DX} 0)">
    <path d="M106 236Q160 246 214 222L216 270L106 270Z" fill="#5a1417"/>
    <path d="M150 238L212 220" stroke="#efe4cc" stroke-width="3" stroke-linecap="round"/>
    ${[160, 176, 192, 206].map((x) => `<path d="M${x} ${fx(236 - (x - 150) * 0.29)}V${fx(250 - (x - 150) * 0.2)}" stroke="#efe4cc" stroke-width="2.2" stroke-linecap="round"/>`).join('')}
  </g>`

// The sleigh's near side, runners and trim, drawn over its load so that only the top of the boxes shows.
export const sleighFront = (): string => `<svg viewBox="0 0 ${ROOM.w} ${ROOM.h}"><g filter="url(#crayon)" transform="translate(${SLEIGH_DX} 0)">
    <path d="M104 300L96 318M140 302L136 318M184 302L186 318M222 300L228 318" stroke="#6f5a48" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M84 318H238Q252 318 250 306" stroke="#4e3322" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M84 318Q60 318 60 300Q60 288 72 290Q80 292 76 300" stroke="#4e3322" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M62 296Q62 286 72 288" stroke="#eef3f8" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M150 317H178M206 317H226" stroke="#eef3f8" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M90 248C88 278 98 302 124 302H222Q240 302 240 284V214Q240 196 226 196Q212 198 216 210Q220 218 228 214L228 226Q196 250 156 256Q122 260 102 244Z" fill="#b8282d" stroke="#5a1417" stroke-width="2.5"/>
    <path d="M102 244Q122 260 156 256Q196 250 228 226" stroke="#f1e7d2" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M106 266Q150 276 232 258M110 284Q170 292 234 280" stroke="#d9564e" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/>
    <path d="M216 210Q214 198 226 196Q240 196 240 212" stroke="#f1e7d2" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M102 246C84 246 72 236 76 222C80 210 98 212 98 224C98 232 88 232 88 226" fill="none" stroke="#b8282d" stroke-width="12" stroke-linecap="round"/>
    <path d="M78 216C84 208 98 212 99 222" fill="none" stroke="#eef3f8" stroke-width="5" stroke-linecap="round"/>
    <path d="M128 302Q150 296 172 302" stroke="#eef3f8" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g stroke="#1b5e43" stroke-width="2.4" stroke-linecap="round">${pineSprig}</g>
    <circle cx="210" cy="270" r="3.4" fill="#d9383a"/><circle cx="217" cy="266" r="3" fill="#d9383a"/><circle cx="219" cy="274" r="3" fill="#d9383a"/>
    <ellipse cx="224" cy="276" rx="5" ry="6" fill="#7a5236"/>
  </g></svg>`

// Inside a house: the window, the tree, the floor that n boxes stand on and, once the pile is full, the back of the
// sleigh. The boxes are drawn over it at roomLayout by the gift unit's GiftBoxArt, and sleighFront over the sleigh's
// boxes. Nothing here counts the boxes.
export function room(n: number): string {
  const shadow = n > 3 ? { cy: 310, ry: 28 } : { cy: 318, ry: 16 }
  return `<svg viewBox="0 0 ${ROOM.w} ${ROOM.h}">
    <rect x="40" y="40" width="120" height="120" rx="6" fill="#0d1628" stroke="#6b4a33" stroke-width="8"/>
    <g clip-path="inset(0)"><svg x="44" y="44" width="112" height="112" viewBox="0 0 112 112">${A.forest({ seed: 4, W: 112, G: 100, rows: [['far', 4, 50], ['mid', 3, 70]] })}<circle cx="86" cy="22" r="8" fill="#f6e7b8"/></svg></g>
    <path d="M100 40V160M40 100H160" stroke="#6b4a33" stroke-width="5"/>
    <path d="M36 160H164" stroke="#eef3f8" stroke-width="6" stroke-linecap="round" filter="url(#crayon)"/>
    <ellipse cx="290" cy="170" rx="120" ry="140" fill="url(#glow)"/>
    ${A.treeFine({ seed: 33, cx: 290, top: 40, h: 220, w: 170, tiers: 4, density: 1, snow: 0.35, trunkLength: 42 })}
    ${([[260, 110, '#c63428'], [312, 140, '#f2c46d'], [272, 186, '#3a7ca5'], [320, 214, '#f2c46d'], [250, 230, '#c63428']] as const).map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`).join('')}
    <path d="M290 30l4 9 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#f6cf7a"/>
    <ellipse cx="200" cy="${shadow.cy}" rx="170" ry="${shadow.ry}" fill="#2a1a12" opacity=".5"/>
    ${n > ROOM_PILE_MAX ? sleighBack : ''}
  </svg>`
}
