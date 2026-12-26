// The Toss build's art: Seollal, painted like an ink-and-colour scroll (동양화): brush lines that swell and thin, washes
// that pool at their edges, mist between the hills and bare paper around them. `vite build --mode toss` resolves every
// import of design/art to this file (toss-theme.ts), so a name exported here replaces art.ts's and the callers stay
// the same. Each one keeps the box, the anchor points and the class names of the art it replaces.
import * as base from './art'
import { esc, rng, type TreeOptions } from './art'

export * from './art'

const f = (n: number) => Math.round(n * 10) / 10
// Mineral pigments and ink.
const INK = '#2f2924', RED = '#b3392d', GOLD = '#d6a03a', BLUE = '#3b5a7c', SHELL = '#fbf5e7', WOOD = '#8a5a3c'

// The filters keep art.ts's ids, so everything drawn elsewhere for #crayon comes out in ink here too.
//   #crayon: a brush line, its edge wavering and its ink uneven.  #wash: a colour wash, soft, blotted, darker at the rim.
const uneven = (seed: number, freq: number, from: number, gain: number) =>
  `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${gain} 0 0 0 ${from}" result="grain"/>`
const waver = (seed: number, freq: number, scale: number) =>
  `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d"/>`
const brushFilter = (id: string, scale: number) =>
  `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">${waver(3, 0.09, scale)}${uneven(7, 0.16, 0.42, 1.1)}<feComposite in="d" in2="grain" operator="in"/></filter>`
export const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  ${brushFilter('crayon', 2.2)}${brushFilter('crayon-lg', 4)}${brushFilter('crayon-fine', 1.2)}${brushFilter('crayon-snow', 1.4)}
  <filter id="wash" x="-14%" y="-14%" width="128%" height="128%">${waver(11, 0.05, 5)}<feGaussianBlur in="d" stdDeviation=".7" result="s"/>
    <feGaussianBlur in="s" stdDeviation="2.6" result="b"/><feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -.34 1.2" result="rim"/>
    <feComposite in="s" in2="rim" operator="in" result="p"/>${uneven(23, 0.035, 0.28, 1.25)}<feComposite in="p" in2="grain" operator="in"/></filter>
  <filter id="mist" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="12 6"/></filter>
  ${([['far', '#7f9297', 0.5], ['mid', '#6b8078', 0.62], ['near', '#4e655c', 0.7]] as const).map(([id, c, o]) => `<linearGradient id="hill-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".45" stop-color="${c}" stop-opacity="${o * 0.4}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`).join('')}
  <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f0c98a" stop-opacity=".34"/><stop offset=".55" stop-color="#e9b874" stop-opacity=".1"/><stop offset="1" stop-color="#e9b874" stop-opacity="0"/></radialGradient>
</defs></svg>`

// ---------- the brush ----------
type Pts = readonly number[]
// Points along a smooth line through pts (x, y, x, y, ...).
function curve(pts: Pts, closed = false, per = 7): [number, number][] {
  const n = pts.length / 2, at = (i: number) => (closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i)))
  const out: [number, number][] = []
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), i, at(i + 1), at(i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per
      const s = (o: 0 | 1) => {
        const [p0, p1, p2, p3] = [pts[a * 2 + o], pts[b * 2 + o], pts[c * 2 + o], pts[d * 2 + o]]
        return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
      }
      out.push([s(0), s(1)])
    }
  }
  if (!closed) out.push([pts[n * 2 - 2], pts[n * 2 - 1]])
  return out
}
const area = (pts: Pts) => curve(pts, true).map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('') + 'Z'
// One stroke of the brush as a filled shape: pressed down at the start, drawn out to a point. grow: a root or a branch,
// which only thins.
function brush(pts: Pts, w: number, seed = 1, press: 'swell' | 'taper' | 'even' = 'swell'): string {
  const c = curve(pts), r = rng(seed), ph = r() * 6
  const left: string[] = [], right: string[] = []
  c.forEach(([x, y], i) => {
    const t = i / (c.length - 1), [x0, y0] = c[Math.max(0, i - 1)], [x1, y1] = c[Math.min(c.length - 1, i + 1)]
    const l = Math.hypot(x1 - x0, y1 - y0) || 1
    const p = press === 'swell' ? 0.22 + 0.78 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8) : press === 'taper' ? 1 - 0.82 * t : 0.8
    const h = (w / 2) * p * (0.86 + 0.2 * Math.sin(t * 7 + ph))
    const nx = (-(y1 - y0) / l) * h, ny = ((x1 - x0) / l) * h
    left.push(`${f(x + nx)} ${f(y + ny)}`); right.unshift(`${f(x - nx)} ${f(y - ny)}`)
  })
  return `M${[...left, ...right].join('L')}Z`
}
// Contours: each stroke [points..., ] in ink.
const lines = (all: Pts[], w: number, color = INK, press?: 'swell' | 'taper' | 'even') => `<path d="${all.map((p, i) => brush(p, w, i + 3, press)).join('')}" fill="${color}"/>`
const wash = (inner: string) => `<g filter="url(#wash)">${inner}</g>`
const inked = (inner: string) => `<g filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`

// ---------- pine ----------
type Pal = 'near' | 'mid' | 'far'
const PINE: Record<Pal, { leaf: string; shade: string; needle: string[]; bark: string; ink: string; o: number }> = {
  near: { leaf: '#7d9b78', shade: '#3f5f4d', needle: ['#24382f', '#33513f', '#4f7355'], bark: '#a3694a', ink: '#33261f', o: 1 },
  mid: { leaf: '#9fb39c', shade: '#6f897b', needle: ['#5a7266', '#6d8776', '#86a08a'], bark: '#b08d76', ink: '#75655a', o: 0.8 },
  far: { leaf: '#bccabb', shade: '#9db0a6', needle: ['#93a69c', '#a2b3a8', '#b1c0b3'], bark: '#c2b0a0', ink: '#a89c92', o: 0.62 },
}

type Drawn = { washes: string; trunk: string; needles: string; snow: string }

// A pine as the old painters have it: a bent red trunk with scaled bark, and flat clouds of needles, each needle bunch
// an open fan. Inside the same triangle (cx, top, h, w) as art.ts's fir, so the cards and gifts placed on that line up.
function pine({ seed = 1, cx = 100, top = 10, h = 200, w = 140, tiers = 4, pal = 'near', snow = 1, density = 1, trunk = true, trunkLength = 0 }: TreeOptions & { trunkLength?: number }, fine: boolean): Drawn {
  const r = rng(seed), P = PINE[pal]
  const lean = (r() < 0.5 ? -1 : 1) * w * 0.1
  const axis = (t: number) => cx + lean * Math.sin(t * 6.6) * (1 - t * 0.55)
  const foot = top + h + trunkLength, y0 = top + h * 0.1
  const girth = (t: number) => w * (0.012 + 0.036 * t) * (t > 0.93 ? 1 + (t - 0.93) * 8 : 1)
  const side = (s: number) => Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [axis(t) + s * girth(t) * (0.92 + r() * 0.16), y0 + (foot - y0) * t] })
  let washes = '', lineWork = ''
  const branches: string[] = []
  if (trunk) {
    const L = side(-1), R = side(1)
    washes += `<path d="${[...L, ...R.reverse()].map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('')}Z" fill="${P.bark}"/>`
    R.reverse()
    lineWork += lines([L.flat(), R.flat()], fine ? w * 0.011 : w * 0.024, P.ink)
    if (fine) {
      // Bark: open scales down the trunk, denser on the shaded side.
      const scales: Pts[] = []
      for (let i = 0; i < 46 * density; i++) {
        const t = 0.12 + 0.86 * r(), s = (r() * 1.7 - 0.7) * 0.8, g = girth(t), q = w * (0.008 + r() * 0.006), x = axis(t) + s * g, y = y0 + (foot - y0) * t
        scales.push([x - q, y - q * 0.7, x - q * 0.9, y + q * 0.8, x + q * 0.3, y + q * 1.1, x + q, y])
      }
      lineWork += `<g opacity=".7">${lines(scales, w * 0.0052, P.ink)}</g>`
    }
  }
  const rows = tiers + 2
  const pads: [number, number, number, number][] = []
  for (let k = 0; k < rows; k++) {
    const t = (k + 0.5) / rows, y = top + h * (0.03 + 0.93 * t), hw = (w / 2) * (0.27 + 0.77 * t), ry = (h / rows) * (0.44 + 0.08 * r())
    const n = k === 0 ? 1 : Math.min(4, 1 + Math.ceil(k * 0.62)), flip = k % 2 ? 1 : -1
    for (let i = 0; i < n; i++) {
      const s = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
      const rx = (hw / n) * (n === 1 ? 1 : 1.3) * (0.92 + r() * 0.16)
      const x = cx + s * (hw - rx * 0.86) + (n === 1 ? flip * hw * 0.08 : 0)
      const py = y + flip * s * ry * 0.5 + (r() - 0.5) * ry * 0.2
      pads.push([x, py, rx, ry])
      if (trunk) {
        const bx = axis(t), by = py + ry * 0.9, d = x - bx
        branches.push(brush([bx, by + ry * 0.25, bx + d * 0.35, by - ry * 0.25, bx + d * 0.6, by - ry * 0.05, x + d * 0.25, py + ry * 0.25], w * (fine ? 0.02 : 0.03), i + k * 5, 'taper'))
      }
    }
  }
  const len = fine ? w * 0.036 : w * 0.085
  let needles = '', snows = ''
  for (const [x, y, rx, ry] of pads) {
    // The cloud's wash, its underside deeper.
    const rim = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 6.283, q = 0.92 + 0.2 * r(); return [x + Math.cos(a) * rx * q, y + ry * 0.05 + Math.sin(a) * ry * (Math.sin(a) > 0 ? 0.5 : 1.02) * q] }).flat()
    washes += `<path d="${area(rim)}" fill="${P.leaf}" opacity="${fine ? 0.92 : 0.8}"/><ellipse cx="${f(x + rx * 0.05)}" cy="${f(y + ry * 0.28)}" rx="${f(rx * 0.8)}" ry="${f(ry * 0.26)}" fill="${P.shade}" opacity=".5"/>`
    const fans = Math.max(4, Math.round(((rx * ry) / (len * len)) * (fine ? 2.1 : 1.5) * density))
    const own: string[][] = [[], [], []]
    const spots = Array.from({ length: fans }, () => { const u = (r() * 2 - 1) * 0.96, v = r(); return [x + u * rx, y + ry * 0.42 - v * Math.sqrt(1 - u * u) * ry * 1.15, u, v] }).sort((a, b) => a[1] - b[1])
    for (const [px, py, u, v] of spots) {
      const n = fine ? 13 : 7, l = len * (0.8 + r() * 0.4), tilt = u * 0.35
      const c = own[Math.min(2, Math.floor((v * 0.8 + r() * 0.35) * 2.6))]
      for (let j = 0; j < n; j++) {
        const a = -1.571 + tilt + ((j + 0.5) / n - 0.5) * 2.7, q = l * (0.82 + r() * 0.26) * (1 - 0.12 * Math.abs(a + 1.571))
        c.push(`M${f(px)} ${f(py)}l${f(Math.cos(a) * q)} ${f(Math.sin(a) * q)}`)
      }
    }
    needles += own.map((l, i) => `<path d="${l.join('')}" stroke="${P.needle[i]}"/>`).join('')
    // Snow: the paper's white left along the top.
    if (snow) {
      const caps: string[] = []
      for (let i = 0; i < Math.round((rx / len) * 0.9 * snow); i++) {
        const u = -0.8 + r() * 1.5, q = len * (0.6 + r()), py = y + ry * 0.36 - Math.sqrt(1 - u * u) * ry * 1.2
        caps.push(brush([x + u * rx - q, py + 1.5, x + u * rx, py - len * 0.12, x + u * rx + q * 0.8, py + u * 3 + 1], len * 0.34, i))
      }
      snows += `<path d="${caps.join('')}" fill="${SHELL}"/>`
    }
  }
  const o = P.o < 1 ? ` opacity="${P.o}"` : ''
  return {
    washes: `<g${o}>${washes}</g>`,
    trunk: `<g${o}>${lineWork}<path d="${branches.join('')}" fill="${P.ink}" opacity=".85"/></g>`,
    needles: `<g fill="none" stroke-linecap="round" stroke-width="${f(Math.max(0.5, fine ? w * 0.0032 : w * 0.011))}"${o}>${needles}</g>`,
    snow: snows ? `<g opacity="${pal === 'near' ? 0.9 : 0.6}">${snows}</g>` : '',
  }
}

export function tree(o: TreeOptions & { trunkLength?: number }): string {
  const p = pine(o, false)
  return `<g>${p.washes}${p.trunk}${p.needles}${p.snow}</g>`
}

export function treeFine(o: Omit<TreeOptions, 'pal' | 'trunk'> & { trunkLength?: number }): string {
  const p = pine({ ...o, trunkLength: o.trunkLength ?? (o.h ?? 200) * 0.05 }, true)
  return `${wash(p.washes)}<g filter="url(#crayon)">${p.trunk}</g><g filter="url(#crayon-fine)">${p.needles}</g><g filter="url(#crayon-snow)">${p.snow}</g>`
}

// A range of hills in one wash that fades into mist, with a few strokes of the brush down its slopes.
function hills(r: () => number, W: number, y: number, h: number, pal: Pal): string {
  const step = Math.max(26, W / 44), ph = r() * 9, peaks = W / (h * 2.4)
  const ridge: [number, number][] = []
  for (let x = -step; x <= W + step; x += step) {
    const t = (x / W) * peaks * 3.1416 + ph
    ridge.push([x, y - h * (0.3 + 0.7 * Math.pow(Math.abs(Math.sin(t)), 0.8) * (0.6 + 0.4 * Math.sin(t * 0.37 + ph))) - r() * h * 0.07])
  }
  const top = curve(ridge.flat(), false, 4)
  const d = top.map(([x, yy], i) => `${i ? 'L' : 'M'}${f(x)} ${f(yy)}`).join('')
  const folds: Pts[] = []
  for (const [x, yy] of ridge) if (r() < 0.75) { const s = r() < 0.5 ? -1 : 1, q = h * (0.14 + r() * 0.2); folds.push([x, yy + 2, x + s * q * 0.25, yy + q * 0.5, x + s * q * 0.7, yy + q]) }
  return `${wash(`<path d="${d}L${W + 40} ${y + 6}L-40 ${y + 6}Z" fill="url(#hill-${pal})"/>`)}<g filter="url(#crayon)" opacity="${pal === 'far' ? 0.28 : 0.42}">${lines(folds, Math.max(1.4, h * 0.022), PINE[pal === 'far' ? 'mid' : 'near'].shade)}<path d="${brush(ridge.flat(), Math.max(1.2, h * 0.014), 5, 'even')}" fill="${PINE[pal].shade}"/></g>`
}

// Pines before misty hills, on snow left as bare paper.
export function forest({ seed = 9, W = 1600, G = 400, rows = [['far', 34, 120], ['mid', 22, 170], ['near', 12, 230]] }: Parameters<typeof base.forest>[0] = {}): string {
  const r = rng(seed)
  let s = hills(r, W, G, rows[rows.length - 1][2] * 1.05, 'far') + hills(r, W, G, rows[0][2] * 0.85, 'mid')
  rows.forEach(([pal, count, hMax], ri) => {
    const y = G - ri * 6 + 6
    let g = ''
    // Fewer trees than the fir forest has: the empty paper is part of the picture.
    const n = Math.max(1, Math.round(count * 0.62))
    for (let i = 0; i < n; i++) {
      const h = hMax * (0.5 + r() * 0.45), x = (i + 0.1 + r() * 0.8) * (W / n), foot = G - ri * 6 + (r() - 0.5) * 8
      g += tree({ seed: (seed * 131 + ri * 977 + i * 31) | 0, cx: x, top: foot - h, h: h * 0.84, w: h * (0.66 + r() * 0.18), tiers: h > 120 ? 2 : 1, pal, snow: 0.7, density: 0.8, trunkLength: h * 0.16 })
    }
    const land: number[] = []
    for (let x = -80; x <= W + 80; x += 80) land.push(x, y - 3 - r() * 10)
    const top = curve(land).map(([x, yy], i) => `${i ? 'L' : 'M'}${f(x)} ${f(yy)}`).join('')
    s += `<g filter="url(#crayon-fine)">${g}</g><ellipse cx="${f(W * (0.25 + r() * 0.5))}" cy="${y - 10}" rx="${f(W * 0.42)}" ry="9" fill="${SHELL}" opacity=".8" filter="url(#mist)"/><path d="${top}V${G + 200}H-80Z" fill="${{ far: '#f1e8d3', mid: '#f6eedc', near: SHELL }[pal]}"/><path d="${brush(land, 1.8, ri, 'even')}" fill="${PINE.mid.ink}" opacity=".28" filter="url(#crayon)"/>`
  })
  return s
}

// Snow, with a plum petal among the flakes now and then.
export const snow: typeof base.snow = (canvas, o) => base.snow(canvas, { ...o, colors: ['#ffffff', '#ffffff', '#c9685c', '#ffffff', '#ffffff'] })

// ---------- small things ----------
// A plum blossom in the boneless manner: five petals of wash, stamens in ink.
const petals = (s: number, c: string) =>
  [0, 72, 144, 216, 288].map((a) => `<ellipse rx="${f(5.6 * s)}" ry="${f(6 * s)}" cy="${f(-6.4 * s)}" transform="rotate(${a})" fill="${c}" fill-opacity=".82"/>`).join('')
const stamens = (s: number) =>
  `<path d="${Array.from({ length: 9 }, (_, i) => { const a = i * 0.698 + 0.3; return `M0 0L${f(Math.cos(a) * 5.4 * s)} ${f(Math.sin(a) * 5.4 * s)}` }).join('')}" stroke="${INK}" stroke-width="${f(0.7 * s)}"/>${Array.from({ length: 9 }, (_, i) => { const a = i * 0.698 + 0.3; return `<circle cx="${f(Math.cos(a) * 6 * s)}" cy="${f(Math.sin(a) * 6 * s)}" r="${f(1.05 * s)}" fill="${GOLD}"/>` }).join('')}`
const blossom = (x: number, y: number, s: number, c = RED) =>
  `<g transform="translate(${f(x)} ${f(y)})">${petals(s, SHELL)}${petals(s, c)}${[0, 72, 144, 216, 288].map((a) => `<path d="M0 ${f(-3 * s)}V${f(-9 * s)}" transform="rotate(${a + 8})" stroke="${INK}" stroke-width="${f(0.5 * s)}" opacity=".35"/>`).join('')}${stamens(s)}</g>`

const sun = (x: number, y: number, r: number) =>
  `<g filter="url(#wash)"><circle cx="${x}" cy="${y}" r="${r}" fill="#c4483a"/></g>`

// The year's animal, after Zhao Mengfu's "Sheep and Goat" (c. 1300): a great round body on thin legs, a small head in
// profile, a hair-thin outline and a fleece of ink dabs. It keeps its curled horn, a cord in the accent colour and a gold
// bell. In a 120-wide box, feet at y 118.
const FLEECE = [38, 45, 47, 41, 56, 45, 72, 42, 91, 48, 103, 63, 104, 80, 93, 94, 74, 100, 54, 98, 39, 89, 32, 74, 31, 58]
const HEAD = [31, 32, 25, 35, 20, 42, 13, 50, 10.5, 55, 13, 59, 19, 59.5, 26, 57, 33, 56, 39, 48, 38, 37]
// Dabs of a wet brush, crowded where the fleece turns away from the light: [x, y, spread x, spread y, how many].
const DABS: Pts[] = [[96, 78, 6, 13, 12], [82, 91, 14, 5, 13], [57, 92, 13, 4, 10], [91, 57, 8, 6, 7], [69, 50, 13, 4, 6], [76, 70, 11, 7, 8], [42, 78, 5, 8, 5]]
const fleece = [[4.6, 0.13, 1], [2.9, 0.24, 2], [1.7, 0.5, 3]].map(([size, o, seed]) => {
  const r = rng(seed * 31)
  const at = DABS.flatMap(([x, y, w, h, n]) => Array.from({ length: n }, () => [x + (r() + r() - 1) * w * 1.2, y + (r() + r() - 1) * h * 1.2]))
  // Inside the outline, less half a dab.
  const inside = at.filter(([x, y]) => ((x - 68) / (36 - size / 2)) ** 2 + ((y - 71) / (29 - size / 2)) ** 2 < 1)
  return `<path d="${inside.map(([x, y]) => `M${f(x)} ${f(y)}h.1`).join('')}" stroke="#5b5148" stroke-width="${size}" opacity="${o}"/>`
}).join('')
const sheepLeg = (x: number, y: number, bend: number) => {
  const front = [x - 3.4, y, x - 2.2 + bend, y + (113 - y) * 0.55, x - 2.4, 113], back = [x + 3.6, y, x + 2 + bend, y + (113 - y) * 0.55, x + 1.8, 113]
  return `<path d="M${front.slice(0, 2)}L${front.slice(2, 4)}L${front.slice(4)}L${back.slice(4)}L${back.slice(2, 4)}L${back.slice(0, 2)}Z" fill="#ead9bf"/>${lines([front, back], 1.3, INK, 'even')}<path d="M${x - 2.6} 112.500H${x + 2}L${x + 2.8} 118H${x - 4}Z" fill="#4a3d34"/>`
}
export const sheep = (accent = RED): string =>
  `${inked(`<path d="${area([99, 58, 107, 60, 111, 69, 109, 79, 105, 75, 101, 72])}" fill="${SHELL}"/>${lines([[99, 58, 107, 60, 111, 69, 109, 79], [109, 79, 105, 76, 103, 72]], 1.5)}${sheepLeg(52, 92, 0.8)}${sheepLeg(94, 88, 1.6)}`)}<path d="${area(FLEECE)}${area([32, 32, 44, 32, 52, 42, 46, 54, 34, 57])}" fill="${SHELL}"/><path d="${area(HEAD)}" fill="#f0dfc6"/>
    ${wash(`<path d="M36 84Q62 100 101 78Q100 92 80 99Q50 103 36 84Z" fill="#8d8172" opacity=".42"/><path d="M60 58Q80 50 92 64Q84 80 66 76Q54 70 60 58Z" fill="#9b8f80" opacity=".22"/>`)}
    ${inked(`${fleece}${lines([[38, 45, 47, 41, 56, 45, 72, 42, 91, 48, 103, 63, 104, 80, 93, 94], [93, 94, 74, 100, 54, 98, 39, 89, 32, 74, 31, 58]], 1.35)}
    ${sheepLeg(44, 93, 0)}${sheepLeg(84, 96, 1.2)}<path d="${brush([31, 58, 36, 66, 46, 65, 52, 55], 4.6, 3, 'even')}" fill="${accent}"/><circle cx="37" cy="69" r="3.8" fill="${GOLD}"/><path d="M34 69.500h6M37 70v2.600" stroke="${INK}" stroke-width=".9"/>
    <path d="${area([32, 32, 44, 32, 52, 42, 46, 54, 34, 57])}" fill="${SHELL}"/><path d="${area(HEAD)}" fill="#f0dfc6"/><path d="M13 50Q10 55 13 59L18 59.500Q15 54 17 47Z" fill="#cfae8e" opacity=".6"/>
    ${lines([[31, 32, 25, 35, 20, 42, 13, 50, 10.5, 55, 13, 59], [13, 59, 19, 59.5, 26, 57, 33, 56]], 1.6)}
    ${lines([[12, 56.4, 15.5, 56.6, 18, 55]], 1.1)}${lines([[12.6, 52.4, 14, 51.6, 14.4, 52.8]], 1.2)}
    ${lines([[20.4, 44.6, 23, 42.4, 26.6, 44]], 1.6)}<ellipse cx="23.600" cy="44.600" rx="1.500" ry="1.300" fill="${INK}"/>
    <path d="${area([34, 50, 40, 51, 46, 56, 41, 57, 35, 54])}" fill="#e2c6a6"/>${lines([[34, 50, 40, 51, 46, 56], [46, 56, 41, 57, 35, 54]], 1.3)}
    <path d="${area([27, 35, 28, 30, 33, 28.5, 38, 31, 38, 37, 32, 38])}" fill="${SHELL}"/>${lines([[26, 36, 27, 30, 33, 28.5, 38, 31]], 1.3)}
    <path d="${brush([31, 37, 37, 29, 47, 31, 50, 41, 44, 49, 36, 48, 35, 42, 40, 40], 7, 5, 'taper')}" fill="#a88555"/>${lines([[31, 34, 37, 26, 48, 28, 53, 40, 46, 52, 36, 51], [36, 46, 42, 46, 46, 41, 44, 35, 38, 34, 34, 39]], 1.2)}
    <g opacity=".6">${lines([[38, 26.5, 39, 30, 38, 33], [45, 27, 43.5, 31, 42, 34.500], [51, 33.500, 48, 35, 45, 37], [52, 42, 49, 41.500, 46, 41], [47, 50, 46, 47, 44, 45]], 0.9)}</g>`)}`

const jars = [[32, 34, 40], [86, 32, 36], [60, 40, 48]].map(([x, w, h]) => {
  const body = [x - w * 0.34, 118 - h, x - w * 0.6, 118 - h * 0.62, x - w * 0.5, 118 - h * 0.2, x - w * 0.3, 118, x + w * 0.3, 118, x + w * 0.5, 118 - h * 0.2, x + w * 0.6, 118 - h * 0.62, x + w * 0.34, 118 - h]
  return `<path d="${area(body)}" fill="#8a5f49"/><path d="${area(body)}" fill="#4b352b" opacity=".35" transform="translate(${x * 0.45 + 4} 0) scale(.55 1)"/>${lines([body.slice(0, 8), body.slice(8)], 2.6)}${lines([[x - w * 0.5, 118 - h * 0.58, x, 118 - h * 0.5, x + w * 0.5, 118 - h * 0.58]], 1.6)}<path d="${brush([x - w * 0.5, 119 - h, x, 111 - h, x + w * 0.5, 119 - h], 9, 2)}" fill="${SHELL}"/>${lines([[x - w * 0.46, 120 - h, x, 117 - h, x + w * 0.46, 120 - h]], 1.4)}`
}).join('')
const lantern = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round" stroke-linejoin="round"><path d="M-9 -13H9L11 0H-11Z" fill="${RED}"/><path d="M-11 0H11L9 14H-9Z" fill="${BLUE}"/><path d="M0 -21V-14M-9 -13L-11 0L-9 14M9 -13L11 0L9 14M-3.5 -13V14M3.5 -13V14" fill="none" stroke="${INK}" stroke-width="1.1"/><path d="M-10 -14H10M-10 15H10" stroke="${GOLD}" stroke-width="2.6"/><path d="M-3 17V24M0 17V27M3 17V24" stroke="${RED}" stroke-width="1.5"/></g>`
const lanterns = `${lines([[60, 40, 61, 80, 60, 118], [24, 50, 40, 38, 60, 40, 80, 38, 96, 50]], 5.5, WOOD, 'even')}${lantern(30, 72, 1.15)}${lantern(90, 72, 1.15)}`
export const villageProps = [sheep(), inked(jars), inked(lanterns)].map((art) => (x: number, y: number) =>
  `<g transform="translate(${f(x - 30)} ${f(y - 59)}) scale(.5)">${art}</g>`)

const kite = (accent: string) => `<g transform="rotate(12 60 60)"><path d="M34 24H86V92H34Z" fill="${SHELL}"/>${wash(`<path d="M34 24H86V38H34Z" fill="${accent}"/><path d="M34 79H60V92H34Z" fill="${BLUE}"/><path d="M60 79H86V92H60Z" fill="${GOLD}"/>`)}${inked(`<circle cx="60" cy="58" r="11.5" fill="none" stroke="${accent}" stroke-width="5"/><g opacity=".5">${lines([[34, 24, 60, 58, 86, 92], [86, 24, 60, 58, 34, 92], [60, 24, 60, 58, 60, 92], [34, 58, 60, 58, 86, 58]], 1.3, WOOD, 'even')}</g>${lines([[34, 24, 60, 23.5, 86, 24], [86, 24, 86.5, 58, 86, 92], [86, 92, 60, 92.5, 34, 92], [34, 92, 33.5, 58, 34, 24]], 2.2, INK, 'even')}`)}</g>${inked(lines([[52, 92, 42, 106, 52, 116, 46, 140]], 1.7))}`

// ---------- card fronts ----------
// The fronts are sheets of dyed paper, each in a quiet colour.
const BG: Record<string, string> = { snowflake: '#f3e6c8', sled: '#cfdcd9', house: '#ecd09a', snowman: '#c9695a', tree: '#efdcb4', cookie: '#9c3a31' }
export const templateBg = (id: string): string => BG[id] || '#f3e6c8'
export function motifArt(id: string, accent: string, seed = 1): string {
  accent = esc(accent)
  switch (id) {
    case 'snowflake':
      return `${inked(`${lines([[-6, 158, 14, 128, 34, 104, 48, 82, 72, 58, 100, 22]], 9, '#4a3a31', 'taper')}${lines([[49, 81, 34, 66, 26, 38], [66, 63, 86, 66, 106, 56], [40, 96, 24, 92, 12, 78]], 4, '#4a3a31', 'taper')}`)}${wash(blossom(28, 44, 1.3, accent) + blossom(54, 74, 1.5, accent) + blossom(92, 34, 1.4, accent) + blossom(98, 60, 1.1, accent) + blossom(72, 52, 0.9, '#d98a7c'))}${inked([[28, 44, 1.3], [54, 74, 1.5], [92, 34, 1.4], [98, 60, 1.1], [72, 52, 0.9]].map(([x, y, s]) => `<g transform="translate(${x} ${y})">${stamens(s)}</g>`).join('') + `<circle cx="37" cy="58" r="3.4" fill="${accent}"/><circle cx="82" cy="68" r="3" fill="${accent}"/><circle cx="14" cy="80" r="3.6" fill="${accent}"/><circle cx="103" cy="22" r="3" fill="${accent}"/>`)}`
    case 'sled':
      return `<g opacity=".6">${wash(`<path d="M-6 118Q18 84 40 108Q66 78 90 106Q110 88 128 112V130H-6Z" fill="url(#hill-mid)"/>`)}</g>${kite(accent)}`
    case 'house':
      return `<g transform="translate(6 26) scale(1.08)">${hanok('#5a6470', '#f1e4c8', true)}</g>`
    case 'snowman':
      return sheep(accent)
    case 'tree':
      return `${wash('<circle cx="84" cy="44" r="18" fill="#c4483a"/>')}<g opacity=".7">${wash(`<path d="M-6 116Q24 82 50 106Q84 70 126 110V130H-6Z" fill="url(#hill-far)"/>`)}</g>${treeFine({ seed: seed * 7 + 3, cx: 56, top: 26, h: 84, w: 84, tiers: 2, density: 0.7, snow: 0.5, trunkLength: 18 })}`
    case 'cookie':
      return `${inked(`<g opacity=".7">${lines([[48, 38, 43, 30, 50, 24, 47, 14], [62, 36, 57, 28, 64, 22, 61, 12], [76, 38, 71, 30, 78, 24, 75, 14]], 2.6, '#f3e2bb')}</g>`)}<path d="M20 66Q22 98 48 108Q46 114 42 118H78Q74 114 72 108Q98 98 100 66Q60 40 20 66Z" fill="${SHELL}"/>${wash(`<path d="M72 74Q96 84 98 70Q96 106 66 107Q86 98 72 74Z" fill="#a39a88" opacity=".5"/><ellipse cx="60" cy="66" rx="38" ry="15.5" fill="#e9d5a6"/>`)}${inked(`${[[40, 64], [54, 72], [70, 60], [80, 69], [57, 58]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="4.8" fill="#ffffff"/>${lines([[x - 8, y, x - 5, y + 3.8, x, y + 5, x + 5, y + 3.8, x + 8, y], [x - 8, y, x - 5, y - 3.8, x, y - 5, x + 5, y - 3.8, x + 8, y]], 1)}`).join('')}${lines([[44, 58, 50, 60, 57, 63], [66, 71, 72, 69, 78, 66]], 4, GOLD)}${lines([[52, 66, 57, 65, 61, 62], [72, 74, 68, 76, 64, 76]], 3.4, '#4f7358')}${lines([[67, 64, 71, 65, 76, 68]], 3.2, RED)}
        ${lines([[20, 66, 23, 72.5, 31.7, 78, 44.7, 81.7, 60, 83, 75.3, 81.7, 88.3, 78, 97, 72.5, 100, 66], [20, 66, 23, 59.5, 31.7, 54, 44.7, 50.3, 60, 49, 75.3, 50.3, 88.3, 54, 97, 59.5, 100, 66], [20, 66, 25, 92, 48, 108, 42, 118], [100, 66, 95, 92, 72, 108, 78, 118], [42, 118, 60, 119, 78, 118]], 2.3)}<path d="${brush([27, 86, 60, 99, 93, 86], 3.4, 2, 'even')}" fill="${BLUE}"/>`)}`
  }
  return ''
}
export function motif(id: string, accent: string, seed = 1): string {
  const r = rng(seed + id.length * 17)
  const flakes = Array.from({ length: 11 }, () => `<circle cx="${f(r() * 120)}" cy="${f(r() * 112)}" r="${f(0.7 + r() * 1.3)}" fill="#ffffff" opacity="${f(0.5 + r() * 0.4)}"/>`).join('')
  const m = motifArt(id, accent, seed)
  const land = (y: number) => `<path d="${area([-20, y, 10, y - 4, 40, y - 6, 70, y - 1, 100, y - 4, 140, y - 2, 140, 190, 60, 190, -20, 190])}" fill="${SHELL}"/>`
  const ground = id === 'cookie' ? wash('<path d="M-9 116Q60 110 129 116V169H-9Z" fill="#6f2620"/>') : id === 'snowflake' ? '' : `${land(130)}${inked(`<g opacity=".3">${lines([[-6, 130, 30, 125, 66, 129, 126, 127]], 1.8)}</g>`)}`
  // The painter's seal, in the corner away from the drawing.
  const seal = `<g filter="url(#crayon-fine)"><rect x="98" y="135" width="14" height="16" rx="2" fill="${id === 'cookie' ? GOLD : RED}"/><path d="M34.5 46V52.5H45.5V46M34.5 49.2H45.5M40 52.5V56M31.5 56.5H48.5M34.5 60.2H45.5V65.5" transform="translate(81 109.5) scale(.6)" stroke="${SHELL}" stroke-width="2.3" fill="none"/></g>`
  // What stands on the ground is drawn over it.
  const over = id === 'snowman' ? `${ground}<g transform="translate(0 12)">${m}</g>` : id === 'cookie' || id === 'house' ? ground + m : m + ground
  return `<svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="160" fill="${templateBg(id)}"/>${flakes}${over}${seal}</svg>`
}

// ---------- stickers ----------
const ringOf = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i): Pts => { const a = (i / n) * 6.283; return [20 + Math.cos(a) * from, 20 + Math.sin(a) * from, 20 + Math.cos(a) * ((from + to) / 2), 20 + Math.sin(a) * ((from + to) / 2), 20 + Math.cos(a) * to, 20 + Math.sin(a) * to] })
export function sticker(id: string): string {
  const S: Record<string, string> = {
    // 해
    star: `${lines(ringOf(12, 12.5, 18), 2.6, GOLD)}<circle cx="20" cy="20" r="10" fill="#c4483a"/>${lines([[11, 24, 15, 30, 22, 30.5], [29, 16, 25, 10, 18, 9.5]], 1.4)}`,
    // 복주머니
    ribbon: `<path d="M13 6Q17 9 20 5Q23 9 27 6L25 14H15Z" fill="${RED}"/><path d="M15 14Q4 20 6 28Q8 36 20 36Q32 36 34 28Q36 20 25 14Z" fill="${RED}"/>${lines([[15, 14, 6, 22, 7, 31, 20, 36], [20, 36, 33, 31, 34, 22, 25, 14], [15, 14, 14, 9, 13, 6, 17, 8, 20, 5, 23, 8, 27, 6, 26, 9, 25, 14]], 1.7)}<path d="M13 14.500H27M27 14Q33 14 32 21" stroke="${GOLD}" stroke-width="2.6" fill="none"/><circle cx="20" cy="26" r="4.6" fill="${GOLD}"/>`,
    // 엽전
    bell: `<circle cx="20" cy="20" r="14" fill="#c99a44"/><rect x="16" y="16" width="8" height="8" fill="${SHELL}"/>${lines([[6, 20, 10, 10, 20, 6, 30, 10, 34, 20], [34, 20, 30, 30, 20, 34, 10, 30, 6, 20], [16, 16, 20, 15.5, 24, 16, 24.5, 20, 24, 24, 20, 24.5, 16, 24, 15.5, 20, 16, 16]], 1.8)}<path d="M20 9.500v4M18 11h4M20 27v4M18 29.500h4M10 18.500v3M12 18.500v3M28 18.500v3M30.5 18.500v3" stroke="${INK}" stroke-width="1.2"/>`,
    // 매화
    holly: blossom(20, 21, 1.4),
    // 청사초롱
    candle: lantern(20, 18, 0.88),
    // 양
    mitten: `<g transform="translate(.5 -7.5) scale(.34)">${sheep()}</g>`,
    // 윷
    candy: [[-18, 10], [-6, 17], [7, 23.5], [20, 30]].map(([a, x], i) => `<g transform="translate(${x} 20) rotate(${a})"><rect x="-2.9" y="-14" width="5.8" height="28" rx="2.9" fill="${i === 1 ? '#8a5f42' : '#ecd5a8'}"/>${lines([[-2.9, -12, -3, 0, -2.9, 12], [2.9, -12, 3, 0, 2.9, 12]], 1.2)}${i === 1 ? '' : `<path d="M-1.4 -7l2.8 2.800M1.4 -7l-2.8 2.800M-1.4 -1.400l2.8 2.800M1.4 -1.400l-2.8 2.800M-1.4 4.200l2.8 2.800M1.4 4.200l-2.8 2.8" stroke="${INK}" stroke-width=".9"/>`}</g>`).join(''),
    // 연
    wreath: `<g transform="translate(-4 -3) scale(.4)">${kite(RED)}</g>`,
  }
  // The sheep and the kite bring their own brush.
  const own = id === 'mitten' || id === 'wreath'
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${own ? S[id] : `<g filter="url(#crayon-fine)" stroke-linecap="round" stroke-linejoin="round">${S[id] || ''}</g>`}</svg>`
}

// ---------- lucky pouch ----------
// 복주머니 for the gift box: `ribbon` is its cord, .lid the gathered mouth above it, which tips open.
const BODY = 'M27 31Q10 38 9 54Q8 74 40 75Q72 74 71 54Q70 38 53 31Z'
const MOUTH = 'M27 32Q23 20 18 13Q25 16 29 10Q34 15 40 9Q46 15 51 10Q55 16 62 13Q57 20 53 32Z'
const BODY_INK = lines([[28, 31, 14, 40, 9, 54, 14, 68, 27, 74, 42, 75.5], [52, 31, 66, 40, 71, 54, 67, 67, 55, 73.5, 40, 75.5]], 2.5)
const FOLDS = lines([[33, 35, 25, 41, 20, 51], [47, 35, 56, 41, 60, 51], [38, 36, 36, 39, 35, 43], [43, 36, 45, 39, 46, 42]], 1.5)
const MOUTH_INK = lines([[27, 32, 24, 22, 18, 13, 24, 15, 29, 10, 34, 14, 40, 9], [40, 9, 46, 14, 51, 10, 56, 15, 62, 13, 56, 22, 53, 32]], 2.1) + `<g opacity=".7">${lines([[29, 15, 31, 22, 34, 30], [40, 14, 40, 22, 40, 30], [51, 15, 49, 22, 46, 30]], 1.3)}</g>`
let uid = 0
export function gift(box: string, ribbon: string, size = 64, seed = 1, art = ''): string {
  box = esc(box); ribbon = esc(ribbon); art = esc(art)
  const id = `pc${++uid}`
  const img = (clip: string) => (art ? `<image href="${art}" x="0" y="0" width="80" height="80" clip-path="url(#${id}${clip})" preserveAspectRatio="none"/>` : '')
  return `<svg viewBox="0 0 80 80" width="${size}" height="${size}" aria-hidden="true">${art ? `<defs><clipPath id="${id}b"><path d="${BODY}"/></clipPath><clipPath id="${id}l"><path d="${MOUTH}"/></clipPath></defs>` : ''}<g transform="rotate(${base.giftTilt(seed)} 40 50)" stroke-linecap="round" stroke-linejoin="round">
    <path d="${BODY}" fill="#f0e2c4"/><g filter="url(#wash)"><path d="${BODY}" fill="${box}"/><path d="M62 38Q72 48 70 58Q68 74 40 75Q24 75 15 68Q44 72 56 60Q64 51 62 38Z" fill="#2f1f1a" opacity=".28"/></g>
    <g filter="url(#crayon)"><circle cx="40" cy="55" r="13" fill="${ribbon}"/><path d="M34.5 46V52.500H45.500V46M34.5 49.200H45.500M40 52.500V56M31.5 56.500H48.500M34.5 60.200H45.500V65.5" stroke="${box}" stroke-width="1.9" fill="none"/>${BODY_INK}<g opacity=".7">${FOLDS}</g></g>${img('b')}
    <g class="lid"><path d="${MOUTH}" fill="#f0e2c4"/><g filter="url(#crayon)"><path d="${MOUTH}" fill="${box}"/>${MOUTH_INK}</g>${img('l')}</g>
    <g filter="url(#crayon)" fill="none"><path d="M26 32Q40 36 54 32" stroke="${INK}" stroke-width="5.4" opacity=".55"/><path d="M26 32Q40 36 54 32" stroke="${ribbon}" stroke-width="4"/><path d="M53 32Q64 24 66 31Q65 37 54 33Q64 40 61 50M54 33Q70 38 69 46" stroke="${INK}" stroke-width="3.4" opacity=".5"/><path d="M53 32Q64 24 66 31Q65 37 54 33Q64 40 61 50M54 33Q70 38 69 46" stroke="${ribbon}" stroke-width="2.4"/><path d="M60 50L59 57M61 50V58M62 50L63 57M68 46L67 53M69 46V54M70 46L71 53" stroke="${ribbon}" stroke-width="1.6"/></g>
  </g></svg>`
}

// Only the pouch takes paint: its body and its mouth.
export function clipToWrapping(ctx: CanvasRenderingContext2D, size: number) {
  const k = size / 80
  const both = new Path2D()
  for (const d of [BODY, MOUTH]) both.addPath(new Path2D(d), new DOMMatrix().scale(k))
  ctx.clip(both)
}

// ---------- hanok (village) ----------
export const ROOFS = ['#5a6470', '#8a4a3e', '#647262', '#b98f52', '#75596a', '#4d6675', '#7b6352']
const WALLS = ['#f1e4c8', '#ecdcbc', '#f5ead3', '#e8d6b4']
const ROOF = 'M3 41Q18 40 27 21Q50 17 73 21Q82 40 97 41Q93 50 84 50Q50 44 16 50Q7 50 3 41Z'
const HANOK_INK = lines([[3, 41, 15, 37, 22, 29, 27, 20], [97, 41, 85, 37, 78, 29, 73, 20], [3, 41, 8, 50, 17, 50, 34, 46.5, 50, 46, 66, 46.5, 83, 50, 92, 50, 97, 41]], 2.4) +
  `<g opacity=".6">${lines([[33, 23, 30, 36, 23, 47], [39, 22, 38, 34, 33, 45], [45, 22, 45, 33, 43, 44], [50, 21, 50, 33, 50, 44], [55, 22, 55, 33, 57, 44], [61, 22, 62, 34, 67, 45], [67, 23, 70, 36, 77, 47]], 1.7)}</g>` +
  lines([[25, 21, 37, 17, 50, 16, 63, 17, 75, 21]], 5, INK, 'even')
// The wall keeps art.ts's <rect>, which village.ts repaints on the member's own house.
function hanok(roof: string, wall: string, lit: boolean): string {
  const door = (x: number, w: number) => `<rect x="${x}" y="56" width="${w}" height="24" fill="${lit ? '#f6dc9c' : '#a89d88'}"/><path d="M${x} 56V80M${x + w} 56V80M${x} 56H${x + w}M${x} 80H${x + w}" stroke="${WOOD}" stroke-width="1.8"/><path d="M${x + w / 2} 56V80M${x + w / 4} 57V79M${x + w * 0.75} 57V79M${x} 64H${x + w}M${x} 72H${x + w}" stroke="${WOOD}" stroke-width=".8"/>`
  return `<g filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round"><path d="M12 85H88" stroke="#a89e8d" stroke-width="6"/>
    <rect x="20" y="44" width="60" height="38" fill="${wall}"/>
    ${door(26, 19)}${door(55, 19)}${lines([[21, 47, 21, 65, 21, 83], [50, 47, 50, 65, 50, 83], [79, 47, 79, 65, 79, 83], [19, 52, 50, 51, 81, 52]], 3.6, '#7d4a33', 'even')}
    <path d="${ROOF}" fill="${roof}"/>${HANOK_INK}
    <path d="${brush([25, 18, 37, 13.5, 50, 12.5, 63, 13.5, 75, 18], 4.6, 2)}${brush([5, 39, 15, 35, 21, 27], 4.2, 3)}${brush([95, 39, 85, 35, 79, 27], 4.2, 4)}${brush([36, 31, 45, 29, 56, 31], 3.4, 5)}" fill="${SHELL}"/></g>`
}
export function house(seed: number, roof: string, lit = true): string {
  const wall = WALLS[Math.floor(rng(seed)() * 4)]
  return `<svg viewBox="0 0 100 92" aria-hidden="true">${lit ? '<ellipse cx="50" cy="66" rx="46" ry="26" fill="url(#glow)"/>' : ''}${hanok(esc(roof), wall, lit)}<path d="${brush([6, 89, 50, 85, 94, 89], 5, 2)}" fill="${SHELL}" filter="url(#crayon)"/></svg>`
}

// ---------- decorations of the village and the room ----------
// Over the member's own house.
export const topper = (x: number, y: number, s = 1): string => blossom(x, y, s * 0.95)

// The plaza's pine wears lanterns.
export const plazaDecor = (x: number, y: number): string =>
  `<g filter="url(#crayon-fine)">${lantern(x - 24, y - 26, 0.5)}${lantern(x + 25, y - 34, 0.5)}${lantern(x + 2, y - 60, 0.46)}${lantern(x - 4, y - 6, 0.5)}</g>`

// A folding screen stands where the tree does in the other build, one painting across its four panels.
export const roomTree = (): string => {
  const x0 = 206, w = 42, y0 = 44, h = 222
  const zig = (i: number) => (i % 2 ? 8 : 0)
  const panel = (i: number) => `M${x0 + i * w} ${y0 + zig(i)}L${x0 + (i + 1) * w} ${y0 + zig(i + 1)}V${y0 + h + zig(i + 1)}L${x0 + i * w} ${y0 + h + zig(i)}Z`
  const four = [0, 1, 2, 3], r = rng(5)
  return `${four.map((i) => `<path d="${panel(i)}" fill="${i % 2 ? '#eadbb9' : '#f3e7cb'}"/>`).join('')}
    <svg x="${x0}" y="${y0 + 8}" width="${w * 4}" height="${h - 8}" viewBox="0 0 ${w * 4} ${h - 8}">${wash('<circle cx="130" cy="38" r="17" fill="#c4483a"/>')}${hills(r, 168, 150, 74, 'far')}${hills(r, 168, 186, 60, 'mid')}${inked(`<g opacity=".5">${lines([[14, 36, 22, 28, 32, 31, 42, 27, 52, 34], [32, 74, 40, 68, 50, 71, 58, 68, 66, 74]], 1.7)}</g>`)}${wash(`<path d="M-9 214Q30 176 84 196T178 184V224H-9Z" fill="#a9b89c"/>`)}</svg>
    ${treeFine({ seed: 33, cx: 292, top: 92, h: 130, w: 132, tiers: 3, density: 0.8, snow: 0, trunkLength: 26 })}
    <g filter="url(#crayon)" fill="none" stroke-linejoin="round">${four.map((i) => `<path d="${panel(i)}" stroke="#6b2f27" stroke-width="5.5"/><path d="${panel(i)}" stroke="${GOLD}" stroke-width="1.2"/>`).join('')}</g>`
}

// A wooden cart for the sleigh, on the same spot: the load shows above its side. village.ts puts #crayon on both.
export const sleighBack = `<path d="M100 250L104 226H232L238 250V276H100Z" fill="#6d4c38"/>${lines([[104, 228, 168, 226, 232, 228]], 4, INK, 'even')}`
export const sleighFront = `<g stroke-linecap="round" stroke-linejoin="round">
    ${lines([[100, 270, 80, 252, 60, 236], [100, 282, 80, 266, 58, 250], [57, 233, 61, 243, 64, 254]], 7, '#6d4c38', 'even')}
    <path d="M92 252H244L236 300H102Z" fill="#b48a5e"/><path d="M102 284H238L236 300H102Z" fill="#5a4030" opacity=".3"/>
    ${lines([[92, 252, 168, 254, 244, 252], [92, 252, 97, 276, 102, 300], [244, 252, 240, 276, 236, 300], [102, 300, 168, 301, 236, 300]], 3)}<g opacity=".6">${lines([[96, 268, 168, 270, 240, 268], [99, 284, 168, 286, 238, 284], [124, 254, 126, 276, 128, 299], [212, 254, 210, 276, 208, 299]], 2)}</g>
    <path d="${brush([92, 253, 168, 263, 244, 253], 8, 3, 'even')}" fill="${RED}"/>
    ${[126, 210].map((x) => `<circle cx="${x}" cy="300" r="21" fill="#d8bd90"/><path d="M${x} 282V318M${x - 18} 300H${x + 18}M${x - 13} 287L${x + 13} 313M${x + 13} 287L${x - 13} 313" stroke="#6d4c38" stroke-width="2.6"/>${lines([[x - 21, 300, x - 15, 285, x, 279, x + 15, 285, x + 21, 300], [x + 21, 300, x + 15, 315, x, 321, x - 15, 315, x - 21, 300]], 5.5, INK, 'even')}<circle cx="${x}" cy="300" r="4.5" fill="${RED}"/>`).join('')}</g>`

// ---------- the home's picture (scripts/tree-images.mjs) ----------
// The red sun over misty hills.
export const homeSun = `${sun(300, 118, 44)}${hills(rng(12), 390, 470, 200, 'far')}<ellipse cx="150" cy="420" rx="190" ry="26" fill="#fbf3e0" opacity=".9" filter="url(#mist)"/>`
export const homeFoot = `<g transform="translate(272 404) scale(.92)">${sheep()}</g><g transform="translate(-4 438) scale(.6)"><g transform="translate(120 0) scale(-1 1)">${sheep(GOLD)}</g></g>`

// The drawing tool: a flat brush held at a slant, so a line thickens and thins as it turns, and runs dry at its edges.
export const brushStroke: typeof base.brushStroke = (ctx, x0, y0, x1, y1, width, color, random) => {
  const hairs = Math.max(5, Math.round(width / 1.6))
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(0.8, (width / hairs) * 1.7)
  for (let i = 0; i < hairs; i++) {
    const o = (i / (hairs - 1) - 0.5) * width, edge = Math.abs(o) / (width / 2)
    if (random() < edge * edge * 0.45) continue
    ctx.globalAlpha = 0.95 - edge * 0.35
    ctx.beginPath()
    ctx.moveTo(x0 + o * 0.78, y0 - o * 0.62)
    ctx.lineTo(x1 + o * 0.78, y1 - o * 0.62)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

// ---------- icons ----------
const line = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
export const icon: typeof base.icon = {
  ...base.icon,
  tree: line('<path d="M8 7.5c-1.5-3 2-5 4-4 2.5-1 5.5 1 4 4z"/><path d="M4 14.5c-2-3 1-5 3.5-4 2-2 7-2 9 0 2.5-1 5.5 1 3.5 4z"/><path d="M12 7.5c1 1 .5 1.5.5 2M12 14.5c-1 2 .5 4-.5 6.5M9.5 21h5"/>'),
  gift: line('<path d="M9.5 8C5.5 10 4 13 4 15.5 4 19 7.5 21 12 21s8-2 8-5.5c0-2.5-1.5-5.5-5.5-7.5z"/><path d="M9.5 8C9 6 8 4.5 7 3.5c2 .5 2.5 0 3-1 1.5 1.5 2.5 1.5 4 0 .5 1 1 1.5 3 1-1 1-2 2.5-2.5 4.5M8.5 8h7"/><circle cx="12" cy="14.5" r="2"/>'),
}
