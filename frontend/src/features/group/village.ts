import * as A from '../../design/art'

// The group home map: a forest village with one house per member along three snowy roads. Ported from the
// prototype's screens-b.js. The spots are seeded by the member count, so a group looks the same on every visit.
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
type Plot = { x: number; y: number; lot: boolean; box: Box }
type Tree = { x: number; y: number; h: number; pal?: 'near' | 'mid' }

export type Layout = {
  W: number
  H: number
  cx: number
  cy: number
  roads: Pt[][]
  plaza: { x: number; y: number; box: Box }
  pond: { x: number; y: number; rx: number; ry: number; box: Box }
  // One per house in member order, then the empty lot.
  plots: Plot[]
  shrubs: Tree[]
  forest: Tree[]
  clearing: string
  stage: 1 | 2
}

const ROOFS = ['#9e2a2b', '#1f5c44', '#2b5b84', '#c68b39', '#7a2e46', '#264653', '#8c3b4a']
const ROAD_ANG = [-1.92, 0.35, 2.44]
const MY_WALL = /(<rect x="20" y="44" width="60" height="38" fill=")[^"]+/

const bez = (c: Pt[], t: number): Pt =>
  [0, 1].map((k) => (1 - t) ** 3 * c[0][k] + 3 * (1 - t) ** 2 * t * c[1][k] + 3 * (1 - t) * t * t * c[2][k] + t ** 3 * c[3][k]) as Pt
const fx = (n: number) => Math.round(n * 10) / 10
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

// Geometry for n houses and one empty lot. The clearing grows until every plot fits without touching another.
export function layout(n: number): Layout {
  const per = Math.ceil((n + 1) / 3)
  // ponytail: grow-and-retry; a few passes at most for the 30 members a group can hold
  for (let R = Math.max(210, 40 + 56 * per); ; R *= 1.06) {
    const V = layoutAt(n, R, per)
    if (V) return V
  }
}

function layoutAt(n: number, R: number, per: number): Layout | null {
  const r = A.rng(1225 + n)
  const rx = R * 1.12, ry = R * 0.86, M = 170
  const W = Math.round(2 * rx + 2 * M), H = Math.round(2 * ry + 2 * M + 40)
  const cx = W / 2, cy = H / 2 + 20
  const P = (a: number, s: number): Pt => [cx + Math.cos(a) * rx * s, cy + Math.sin(a) * ry * s]
  const ph = [r() * 6.28, r() * 6.28]
  const edge = (th: number) => 1 + 0.05 * Math.sin(5 * th + ph[0]) + 0.035 * Math.sin(9 * th + ph[1])
  const norm = (x: number, y: number): Pt => {
    const u = (x - cx) / rx, v = (y - cy) / ry
    return [Math.hypot(u, v), Math.atan2(v, u)]
  }
  const roads = ROAD_ANG.map((a, i) => {
    const w = (i % 2 ? 1 : -1) * 0.2
    return [P(a, 54 / Math.hypot(rx * Math.cos(a), ry * Math.sin(a))), P(a + w, 0.55), P(a - w, 1.0), P(a + w * 0.5, 1.75)]
  })
  const lines = roads.map((c) => {
    const pts: { x: number; y: number; L: number }[] = []
    let L = 0
    for (let i = 0; i <= 140; i++) {
      const [x, y] = bez(c, i / 140)
      if (i) L += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y)
      pts.push({ x, y, L })
    }
    return pts
  })
  const roadPts = lines.flat()
  const roadDist = (x: number, y: number) => Math.min(...roadPts.map((p) => Math.hypot(p.x - x, p.y - y)))
  const plaza = { x: cx, y: cy, box: [cx - 60, cy - 126, cx + 60, cy + 40] as Box }
  const prx = R * 0.2, pry = R * 0.11
  const pondAt = (s: number) => {
    const [x, y] = P(-0.79, s)
    return { x, y, rx: prx, ry: pry, box: [x - prx - 8, y - pry - 8, x + prx + 8, y + pry + 8] as Box }
  }
  let ps = 0.55
  while (hit(pondAt(ps).box, plaza.box)) ps += 0.04
  const pond = pondAt(ps)
  const plots: Plot[] = []
  const cursor = [70, 70, 70]
  for (let k = 0; k <= n; k++) {
    const i = k % 3, j = Math.floor(k / 3), pts = lines[i]
    // The box around a house and its name tag.
    const lot = k === n, hw = lot ? 62 : 44, up = 62, down = 30
    const side = (j + i) % 2 ? 1 : -1
    let placed: Plot | null = null
    // Slide outward along the road until this plot clears every plot, the plaza and the pond.
    for (let L = cursor[i] + 6 + r() * 14; L < pts[pts.length - 1].L; L += 4) {
      const b = Math.max(1, pts.findIndex((p) => p.L >= L)), p0 = pts[b - 1], p1 = pts[b]
      const tl = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1, nx = -(p1.y - p0.y) / tl, ny = (p1.x - p0.x) / tl
      const off = 18 + Math.abs(nx) * hw + (Math.abs(ny) * (up + down)) / 2
      const x = p0.x + nx * side * off, y = p0.y + ny * side * off + (up - down) / 2
      const box: Box = [x - hw, y - up, x + hw, y + down]
      if (hit(box, plaza.box) || hit(box, pond.box) || plots.some((p) => hit(box, p.box))) continue
      placed = { x, y, lot, box }
      cursor[i] = L
      break
    }
    if (!placed || norm(placed.x, placed.y)[0] > 0.9) return null
    plots.push(placed)
  }
  const inBox = (x: number, y: number, b: Box, pad = 0) => x > b[0] - pad && x < b[2] + pad && y > b[1] - pad && y < b[3] + pad
  const blocked = (x: number, y: number, pad: number) =>
    inBox(x, y, plaza.box, pad) || inBox(x, y, pond.box, pad) || plots.some((p) => inBox(x, y, p.box, pad))
  const shrubs: Tree[] = []
  for (let t = 0; t < 160 && shrubs.length < 5 + per * 2; t++) {
    const a = r() * 6.283, s = 0.3 + r() * 0.6, [x, y] = P(a, s)
    if (blocked(x, y, 12) || roadDist(x, y) < 28 || shrubs.some((q) => Math.hypot(q.x - x, q.y - y) < 44)) continue
    shrubs.push({ x, y, h: 34 + r() * 16 })
  }
  const forest: Tree[] = []
  for (let gy = -30; gy < H + 90; gy += 42) {
    for (let gx = -20; gx < W + 20; gx += 42) {
      const x = gx + (r() - 0.5) * 28, y = gy + (r() - 0.5) * 24
      const [d, th] = norm(x, y), depth = d - edge(th)
      if (depth < 0.03 || r() > Math.min(0.95, 0.5 + depth * 2.4)) continue
      if (roadDist(x, y) < 22 || plots.some((p) => Math.abs(p.x - x) < 44 && y - p.y > -6 && y - p.y < 58)) continue
      const h = 40 + Math.min(1, depth / 0.6) * 84 + r() * 14
      forest.push({ x, y, h, pal: depth < 0.22 ? 'near' : 'mid' })
    }
  }
  const clearing =
    Array.from({ length: 80 }, (_, i) => {
      const th = (i / 80) * 6.283, p = P(th, edge(th))
      return `${i ? 'L' : 'M'}${fx(p[0])} ${fx(p[1])}`
    }).join('') + 'Z'
  return { W, H, cx, cy, roads, plaza, pond, plots, shrubs, forest, clearing, stage: n > 9 ? 2 : 1 }
}

const star = (x: number, y: number, s = 1) =>
  `<path transform="translate(${fx(x)} ${fx(y)}) scale(${s})" d="M0 -10l3 6.5 7 .8-5.2 4.7 1.5 7L0 5.5-6.3 9l1.5-7L-10 -2.7l7-.8z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1"/>`

const blob = (x: number, y: number, rx: number, ry: number, k: number) =>
  Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * 6.283, w = 1 + 0.08 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 7 + k * 2)
    return `${i ? 'L' : 'M'}${fx(x + Math.cos(a) * rx * w)} ${fx(y + Math.sin(a) * ry * w)}`
  }).join('') + 'Z'

// Houses and name tags carry data-go (the house's address); the empty lot carries data-lot. The lot is drawn only
// while people can still be invited.
export function villageMap(ms: Villager[], lot: boolean): { svg: string; cx: number; cy: number; stage: 1 | 2 } {
  const V = layout(ms.length)
  const roadD = V.roads.map((c) => `M${c.map((p) => `${fx(p[0])} ${fx(p[1])}`).join(' ').replace(/^(\S+ \S+) /, '$1 C')}`).join('')
  const { pond: pd, plaza: pz } = V
  const ground = `<rect width="${V.W}" height="${V.H}" fill="#0f1a2c"/>
      <g filter="url(#crayon)"><path d="${V.clearing}" fill="#8696ae"/><path d="${V.clearing}" fill="#a4b3c8" transform="translate(${fx(V.cx * 0.12)} ${fx(V.cy * 0.12)}) scale(.88)" opacity=".7"/></g>
      <g filter="url(#crayon)" fill="none" stroke-linecap="round"><path d="${roadD}" stroke="#c9d4e2" stroke-width="30"/><path d="${roadD}" stroke="#eef3f8" stroke-width="16" opacity=".85"/><path d="${roadD}" stroke="#a9b7ca" stroke-width="3" stroke-dasharray="1 11"/></g>
      <g filter="url(#crayon)"><path d="${blob(pd.x, pd.y, pd.rx + 7, pd.ry + 6, 2)}" fill="#e6edf5"/><path d="${blob(pd.x, pd.y, pd.rx, pd.ry, 2)}" fill="#2f5878"/>
        <path d="M${fx(pd.x - pd.rx * 0.5)} ${fx(pd.y - pd.ry * 0.2)}l${fx(pd.rx * 0.35)} ${fx(-pd.ry * 0.25)}M${fx(pd.x + pd.rx * 0.1)} ${fx(pd.y + pd.ry * 0.3)}l${fx(pd.rx * 0.3)} ${fx(-pd.ry * 0.2)}" stroke="#bcd6ea" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>
      <ellipse cx="${fx(pz.x)}" cy="${fx(pz.y)}" rx="120" ry="80" fill="url(#glow)"/>
      <g filter="url(#crayon)"><ellipse cx="${fx(pz.x)}" cy="${fx(pz.y + 4)}" rx="56" ry="36" fill="#cdd7e4" stroke="#8a9bb3" stroke-width="3" stroke-dasharray="7 6"/></g>`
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
  V.forest.forEach((t, i) => objs.push({ y: t.y, tree: use(t.pal ?? 'near', (i * 7) % 6, t.x, t.y, t.h) }))
  V.shrubs.forEach((t, i) => objs.push({ y: t.y, tree: use('shrub', i, t.x, t.y, t.h) }))
  objs.push({
    y: pz.y + 6,
    tree: A.tree({ seed: 33, cx: pz.x, top: pz.y - 118, h: 124, w: 92, tiers: 4, snow: 0.6, density: 0.8 }),
    svg:
      ([[-16, -58, '#c63428'], [18, -40, '#f2c46d'], [-24, -20, '#3a7ca5'], [22, -10, '#c63428'], [-4, -84, '#f2c46d']] as const)
        .map(([dx, dy, c]) => `<circle cx="${fx(pz.x + dx)}" cy="${fx(pz.y + dy)}" r="3.5" fill="${c}"/>`)
        .join('') + star(pz.x, pz.y - 104, 1.2),
  })
  const tags: { x: number; y: number; text: string; lot?: boolean; dot?: boolean; me?: boolean; hit: string }[] = []
  V.plots.forEach((p, k) => {
    const { x, y } = p
    if (p.lot) {
      if (!lot) return
      objs.push({ y, svg: `<g class="vlot" data-lot role="button" tabindex="0" aria-label="빈 땅, 초대하기"><rect x="${fx(x - 36)}" y="${fx(y - 46)}" width="72" height="46" rx="12" fill="rgb(255 255 255 / .12)" stroke="#eef3f8" stroke-width="2" stroke-dasharray="6 5"/><path d="M${fx(x)} ${fx(y - 32)}v18M${fx(x - 9)} ${fx(y - 23)}h18" stroke="#eef3f8" stroke-width="2.5" stroke-linecap="round"/></g>` })
      tags.push({ x, y, text: '빈 땅 · 초대하기', lot: true, hit: 'data-lot' })
      return
    }
    // Forest edge in front: a tree clips the lower-right corner of houses on the near (lower) side.
    if (y > V.cy + 40 && k % 2 === 0) objs.push({ y: y + 24, tree: use('near', k, x + 38, y + 24, 46) })
    const m = ms[k]
    const go = `data-go="${A.esc(m.href)}"`
    let house = A.house(k * 13 + 5, ROOFS[(k * 3) % ROOFS.length]).replace('<svg ', `<svg x="${fx(x - 36)}" y="${fx(y - 60)}" width="72" height="66" `)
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
    cx: V.cx,
    cy: V.cy,
    stage: V.stage,
  }
}

// The member's own house, lit, for the empty state.
export const soloHouse = (): string => A.house(5, ROOFS[0]).replace(MY_WALL, '$1#eadfc6')

const ROOM_ROW = 4

export const ROOM = { w: 390, h: 360, box: 64 }

// Where each of n boxes sits under the tree, as the top-left corner of a ROOM.box square in the room's own units.
// k is the box's place in the list given; the spots come back row first, so drawing them in order puts the front
// row on top.
// ponytail: rows of four stack up behind each other, so a house with dozens of boxes piles up over the tree;
// scale the boxes down by row if real groups get there.
export function roomSpots(n: number): { k: number; x: number; y: number }[] {
  return Array.from({ length: n }, (_, k) => {
    const row = Math.floor(k / ROOM_ROW)
    const inRow = Math.min(ROOM_ROW, n - row * ROOM_ROW)
    // Odd rows shift left: to the right a full row would leave the picture.
    return { k, row, x: fx(220 + ((k % ROOM_ROW) - (inRow - 1) / 2) * 62 - (row % 2) * 31), y: 258 - row * 26 }
  })
    .sort((a, b) => b.row - a.row)
    .map(({ k, x, y }) => ({ k, x, y }))
}

// Inside a house: the window, the tree and the floor that n boxes stand on. The boxes themselves are drawn over it
// at roomSpots, by the gift unit's GiftBoxArt. Nothing here counts the boxes.
export function room(n: number): string {
  const rows = Math.ceil(n / ROOM_ROW)
  return `<svg viewBox="0 0 ${ROOM.w} ${ROOM.h}">
    <rect x="40" y="40" width="120" height="120" rx="6" fill="#0d1628" stroke="#6b4a33" stroke-width="8"/>
    <g clip-path="inset(0)"><svg x="44" y="44" width="112" height="112" viewBox="0 0 112 112">${A.forest({ seed: 4, W: 112, G: 100, rows: [['far', 4, 50], ['mid', 3, 70]] })}<circle cx="86" cy="22" r="8" fill="#f6e7b8"/></svg></g>
    <path d="M100 40V160M40 100H160" stroke="#6b4a33" stroke-width="5"/>
    <path d="M36 160H164" stroke="#eef3f8" stroke-width="6" stroke-linecap="round" filter="url(#crayon)"/>
    <ellipse cx="290" cy="170" rx="120" ry="140" fill="url(#glow)"/>
    ${A.treeFine({ seed: 33, cx: 290, top: 40, h: 220, w: 170, tiers: 4, density: 1, snow: 0.35 })}
    ${([[260, 110, '#c63428'], [312, 140, '#f2c46d'], [272, 186, '#3a7ca5'], [320, 214, '#f2c46d'], [250, 230, '#c63428']] as const).map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`).join('')}
    <path d="M290 30l4 9 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#f6cf7a"/>
    <ellipse cx="200" cy="${318 - (rows > 1 ? (rows - 1) * 13 : 0)}" rx="170" ry="${16 + (rows > 1 ? (rows - 1) * 13 : 0)}" fill="#2a1a12" opacity=".5"/>
  </svg>`
}
