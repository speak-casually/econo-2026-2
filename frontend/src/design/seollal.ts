// The Toss build's art: Seollal, in the same crayon hand as art.ts. `vite build --mode toss` resolves every import of
// design/art to this file (vite.config.ts), so a name exported here replaces art.ts's and the callers stay the same.
// Each one keeps the box, the anchor points and the class names of the art it replaces.
import * as base from './art'
import { esc, rng, type TreeOptions } from './art'

export * from './art'

const f = (n: number) => Math.round(n * 10) / 10
const INK = 'rgb(0 0 0 / .35)'
const RED = '#c8322b', GOLD = '#f2b632', SNOW = '#fdfaf3'

// ---------- pine ----------
type Pal = 'near' | 'mid' | 'far'
const NEEDLES: Record<Pal, string[]> = {
  near: ['#1c4a37', '#2b6b4a', '#4a8f58', '#86b970'],
  mid: ['#4f7d68', '#6b9a7c', '#8db591', '#b2cfa8'],
  far: ['#a9bfa6', '#b9ccb1', '#c8d8bd', '#d6e2ca'],
}
const BARK: Record<Pal, string[]> = {
  near: ['#5c2f22', '#8a4730', '#b0633f'],
  mid: ['#8d6a58', '#a5806a', '#b8957d'],
  far: ['#bfae9c', '#c7b8a7', '#cfc2b2'],
}

// One cloud of needles: short strokes fanning up and out from a flat underside, dark below and lit from the upper left.
function cloud(r: () => number, x: number, y: number, rx: number, ry: number, n: number, len: number, layers: string[][], snows: string[], snow: number) {
  for (let i = 0; i < n; i++) {
    const u = (r() * 2 - 1) * (0.55 + 0.45 * r()), roof = Math.sqrt(1 - u * u) * (1 + 0.1 * Math.sin(u * 9 + x))
    const v = Math.pow(r(), 0.8)
    const px = x + u * rx, py = y + ry * 0.45 - v * roof * ry * 1.35
    const lit = v * 0.8 - u * 0.16 + (r() - 0.5) * 0.45
    const a = -1.571 + u * 0.95 + (r() - 0.5) * 0.9, l = len * (0.65 + r() * 0.6)
    layers[lit < 0.2 ? 0 : lit < 0.44 ? 1 : lit < 0.72 ? 2 : 3].push(`M${f(px)} ${f(py)}l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}`)
  }
  // Snow rides the top of the cloud in broken patches.
  const k = Math.round((rx / len) * 1.5 * snow)
  for (let i = 0; i < k; i++) {
    const u = -0.85 + ((i + r() * 0.9) / k) * 1.6, l = len * (0.7 + r() * 0.9)
    if (r() < 0.28) continue
    const py = y + ry * 0.45 - Math.sqrt(1 - u * u) * ry * (1.28 + r() * 0.14)
    snows.push(`M${f(x + u * rx - l / 2)} ${f(py + u * u * 2)}q${f(l / 2)} ${f(-l * 0.28)} ${f(l)} ${f(u * len * 0.3)}`)
  }
}

type Drawn = { bark: string; needles: string; snow: string }

// A Korean pine: a leaning red trunk and flat clouds of needles, wider toward the foot, inside the same triangle (cx,
// top, h, w) as art.ts's fir, so the cards and gifts placed on that one line up.
function pine({ seed = 1, cx = 100, top = 10, h = 200, w = 140, tiers = 4, pal = 'near', snow = 1, density = 1, trunk = true, trunkLength = 0 }: TreeOptions & { trunkLength?: number }, fine: boolean): Drawn {
  const r = rng(seed)
  const lean = (r() < 0.5 ? -1 : 1) * w * 0.1
  const axis = (t: number) => cx + lean * Math.sin(t * 6.6) * (1 - t * 0.55)
  const snows: string[] = [], bark: string[][] = [[], [], []]
  const foot = top + h + trunkLength
  const strands = fine ? 15 : 5
  if (trunk) {
    for (let i = 0; i < strands; i++) {
      const o = i / (strands - 1) - 0.5
      let d = ''
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, tw = w * (0.03 + 0.07 * t) * (k === 10 ? 1.5 : 1)
        d += `${k ? 'L' : 'M'}${f(axis(t) + o * tw + (fine ? (r() - 0.5) * w * 0.006 : 0))} ${f(top + h * 0.12 + (foot - top - h * 0.12) * t)}`
      }
      bark[o < -0.2 ? 2 : o < 0.15 ? 1 : 0].push(d)
    }
  }
  const rows = tiers + 2
  const len = fine ? w * 0.026 : w * 0.07
  const pads: [number, number, number, number][] = []
  for (let k = 0; k < rows; k++) {
    const t = (k + 0.5) / rows, y = top + h * (0.03 + 0.93 * t), hw = (w / 2) * (0.27 + 0.77 * t), ry = (h / rows) * (0.44 + 0.08 * r())
    // The clouds of a row step up and down, one to four of them.
    const n = k === 0 ? 1 : Math.min(4, 1 + Math.ceil(k * 0.62))
    const flip = k % 2 ? 1 : -1
    for (let i = 0; i < n; i++) {
      const s = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
      const rx = (hw / n) * (n === 1 ? 1 : 1.3) * (0.92 + r() * 0.16)
      const x = cx + s * (hw - rx * 0.86) + (n === 1 ? flip * hw * 0.08 : 0)
      const py = y + flip * s * ry * 0.5 + (r() - 0.5) * ry * 0.2
      pads.push([x, py, rx, ry])
      if (trunk && n > 1 && Math.abs(s) > 0.3) {
        const bx = axis(t), by = py + ry * 0.75
        for (let j = 0; j < (fine ? 4 : 1); j++) bark[j % 3].push(`M${f(bx)} ${f(by + j * w * 0.006)}Q${f((bx + x) / 2)} ${f(by - ry * 0.05 + j)} ${f(x)} ${f(py + ry * 0.2 + j * 0.6)}`)
      }
    }
  }
  const drawn: string[] = []
  for (const [x, y, rx, ry] of pads) {
    const own: string[][] = [[], [], [], []], top_: string[] = []
    const n = Math.round(((rx * ry) / (len * len)) * (fine ? 13 : 7) * density)
    cloud(r, x, y, rx, ry, n, len, own, top_, snow)
    // Each cloud lies over the one above it, its shade first.
    drawn.push(own.map((l, i) => (l.length ? `<path d="${l.join('')}" stroke="${NEEDLES[pal][i]}"/>` : '')).join(''))
    if (fine) snows.push(...top_)
    else if (top_.length) drawn.push(`<path d="${top_.join('')}" stroke="${SNOW}" stroke-width="${f(Math.max(1.6, w * 0.026))}" opacity="${pal === 'near' ? 0.95 : 0.7}"/>`)
  }
  const sw = fine ? w * 0.0085 : w * 0.034
  return {
    bark: trunk ? `<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${f(fine ? w * 0.008 : w * 0.024)}">${bark.map((b, i) => `<path d="${b.join('')}" stroke="${BARK[pal][i]}"/>`).join('')}</g>` : '',
    needles: `<g fill="none" stroke-linecap="round" stroke-width="${f(sw)}">${drawn.join('')}</g>`,
    snow: snows.length ? `<path d="${snows.join('')}" fill="none" stroke="${SNOW}" stroke-width="${f(w * 0.012)}" stroke-linecap="round" opacity=".95"/>` : '',
  }
}

export function tree(o: TreeOptions & { trunkLength?: number }): string {
  const p = pine(o, false)
  return `<g>${p.bark}${p.needles}${p.snow}</g>`
}

export function treeFine(o: Omit<TreeOptions, 'pal' | 'trunk'> & { trunkLength?: number }): string {
  const p = pine({ ...o, trunkLength: o.trunkLength ?? (o.h ?? 200) * 0.05 }, true)
  return `<g filter="url(#crayon)">${p.bark}</g><g filter="url(#crayon-fine)">${p.needles}</g><g filter="url(#crayon-snow)">${p.snow}</g>`
}

// Pines standing on snowy hills, one hill to a row.
export function forest({ seed = 9, W = 1600, G = 400, rows = [['far', 34, 120], ['mid', 22, 170], ['near', 12, 230]] }: Parameters<typeof base.forest>[0] = {}): string {
  const r = rng(seed)
  let s = ''
  rows.forEach(([pal, count, hMax], ri) => {
    const y = G - ri * 6 + 6
    let g = ''
    for (let i = 0; i < count; i++) {
      const h = hMax * (0.5 + r() * 0.45), x = (i + 0.15 + r() * 0.7) * (W / count), foot = G - ri * 6 + (r() - 0.5) * 8
      g += tree({ seed: (seed * 131 + ri * 977 + i * 31) | 0, cx: x, top: foot - h, h: h * 0.84, w: h * (0.62 + r() * 0.16), tiers: h > 120 ? 2 : 1, pal, snow: 0.8, density: 0.6, trunkLength: h * 0.16 })
    }
    let hill = `M0 ${f(y - hMax * 0.2)}`
    const step = Math.max(130, W / 7)
    for (let x = 0; x < W; x += step) hill += `Q${f(x + step / 2)} ${f(y - hMax * (0.3 + r() * 0.4))} ${f(x + step)} ${f(y - hMax * (0.12 + r() * 0.12))}`
    let d = `M0 ${y}`
    for (let x = 0; x <= W; x += 80) d += `Q${x + 40} ${f(y - 10 - r() * 12)} ${x + 80} ${f(y + (r() - 0.5) * 6)}`
    if (pal === 'far') s += `<path d="${hill}V${G + 200}H0Z" fill="#f3dcb4" filter="url(#crayon)"/>`
    s += `<g filter="url(#crayon)">${g}</g><path d="${d}L${W} ${G + 200}L0 ${G + 200}Z" fill="${{ far: '#f6e6c8', mid: '#faf0dc', near: '#fffaf0' }[pal]}" filter="url(#crayon)"/>`
  })
  return s
}

// Snow, with a plum petal among the flakes now and then.
export const snow: typeof base.snow = (canvas, o) => base.snow(canvas, { ...o, colors: ['#ffffff', '#ffffff', '#e2574c', '#ffffff', '#f2b632'] })

// ---------- small things ----------
const blossom = (x: number, y: number, s: number, c = RED) =>
  `<g transform="translate(${f(x)} ${f(y)}) scale(${s})">${[0, 72, 144, 216, 288].map((a) => `<circle r="5.4" cy="-6" transform="rotate(${a})" fill="${c}" stroke="${INK}" stroke-width=".8"/>`).join('')}<circle r="3.4" fill="${GOLD}"/></g>`

const sun = (x: number, y: number, r: number) =>
  `<g filter="url(#crayon)"><circle cx="${x}" cy="${y}" r="${r}" fill="#e4483a"/><path d="${Array.from({ length: 9 }, (_, i) => { const v = -0.8 + i * 0.2, half = Math.sqrt(1 - v * v) * 0.86; return `M${f(x - r * half)} ${f(y + v * r + 3)}L${f(x + r * half * 0.9)} ${f(y + v * r - 4)}` }).join('')}" stroke="#ef6a51" stroke-width="${f(r * 0.07)}" stroke-linecap="round" opacity=".7"/></g>`

// The year's animal, a sheep in a red collar with a gold bell. In a 120-wide box, feet at y 118.
export const sheep = (accent = RED): string => {
  const wool = [[38, 74, 15], [52, 64, 16], [68, 64, 16], [84, 72, 15], [90, 86, 13], [78, 96, 15], [60, 98, 16], [42, 94, 15], [32, 86, 12]]
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <path d="M44 102V117M56 104V117M74 104V117M85 101V117" stroke="#4a3a34" stroke-width="6.5"/>
    <g fill="#fffaf0" stroke="#c9b79c" stroke-width="2.4">${wool.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <ellipse cx="61" cy="82" rx="30" ry="21" fill="#fffaf0"/>
    <path d="M46 80q5 -7 10 0q-5 5 -8 1M66 88q5 -7 10 0q-5 5 -8 1M62 72q4 -6 9 0" stroke="#d8c8ad" stroke-width="2" fill="none"/>
    <path d="M19 58Q10 58 9 66Q17 70 23 64Z" fill="#e9cdb2" stroke="#8c6a55" stroke-width="1.6"/><path d="M45 56Q54 54 56 62Q49 68 42 63Z" fill="#e9cdb2" stroke="#8c6a55" stroke-width="1.6"/>
    <path d="M20 54Q20 44 32 44Q45 44 45 56Q45 76 33 79Q21 76 20 54Z" fill="#f6e2cc" stroke="#8c6a55" stroke-width="2"/>
    <g fill="#fffaf0" stroke="#c9b79c" stroke-width="2"><circle cx="24" cy="47" r="7"/><circle cx="41" cy="47" r="7"/><circle cx="32" cy="42" r="8"/></g>
    <circle cx="27.5" cy="61" r="2.1" fill="#33251f"/><circle cx="38" cy="61" r="2.1" fill="#33251f"/>
    <path d="M30 69q2.7 2.6 5.4 0M32.7 67v2" stroke="#8a4a3c" stroke-width="1.8" fill="none"/>
    <circle cx="24" cy="67" r="2.6" fill="#ef9a86" opacity=".8"/><circle cx="41" cy="67" r="2.6" fill="#ef9a86" opacity=".8"/>
    <path d="M23 79Q33 87 46 78" stroke="${accent}" stroke-width="5.5" fill="none"/><circle cx="34" cy="86" r="4.6" fill="${GOLD}" stroke="#94681a" stroke-width="1.5"/>
  </g>`
}

// A jar stand under snow, and a pair of lanterns: what stands on empty village spots beside the sheep.
const jars = `<g stroke-linecap="round" stroke-linejoin="round">${[[34, 34, 40], [84, 32, 36], [60, 40, 48]].map(([x, w, h]) => `<path d="M${x - w * 0.34} ${118 - h}Q${x - w * 0.72} ${118 - h * 0.5} ${x - w * 0.34} 118H${x + w * 0.34}Q${x + w * 0.72} ${118 - h * 0.5} ${x + w * 0.34} ${118 - h}Z" fill="#7a4632" stroke="#46261a" stroke-width="2.4"/><path d="M${x - w * 0.42} ${118 - h * 0.55}Q${x} ${118 - h * 0.45} ${x + w * 0.42} ${118 - h * 0.55}" stroke="#a8694c" stroke-width="2.6" fill="none"/><path d="M${x - w * 0.42} ${117 - h}Q${x} ${106 - h} ${x + w * 0.42} ${117 - h}" stroke="${SNOW}" stroke-width="8" fill="none"/>`).join('')}</g>`
const lantern = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round" stroke-linejoin="round"><path d="M0 -20V-14" stroke="#6b4a33" stroke-width="2"/><path d="M-9 -13H9L11 0H-11Z" fill="#d3372f"/><path d="M-11 0H11L9 14H-9Z" fill="#2f62a0"/><path d="M-9 -13H9L11 0L9 14H-9L-11 0Z" fill="none" stroke="#5a2a20" stroke-width="1.6"/><path d="M-3.5 -13V14M3.5 -13V14" stroke="${GOLD}" stroke-width="1.2" opacity=".7"/><path d="M-10 -14H10M-10 15H10" stroke="${GOLD}" stroke-width="3"/><path d="M0 16V26" stroke="${RED}" stroke-width="2.4"/></g>`
const lanterns = `<path d="M60 118V38M28 48Q60 34 92 48" stroke="#6b4a33" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M30 44Q60 30 90 44" stroke="${SNOW}" stroke-width="4" fill="none" stroke-linecap="round"/>${lantern(30, 72, 1.15)}${lantern(90, 72, 1.15)}`
export const villageProps = [sheep(), jars, lanterns].map((art) => (x: number, y: number) =>
  `<g transform="translate(${f(x - 30)} ${f(y - 59)}) scale(.5)"><g filter="url(#crayon)">${art}</g></g>`)

const kite = (accent: string) => `<g stroke-linejoin="round" stroke-linecap="round" transform="rotate(12 60 60)"><path d="M34 24H86V92H34Z" fill="#fffaf0" stroke="#7a4a2a" stroke-width="2.6"/><path d="M34 24H86V38H34Z" fill="${accent}"/><path d="M34 78H60V92H34Z" fill="#2f62a0"/><path d="M60 78H86V92H60Z" fill="${GOLD}"/><path d="M34 24L86 92M86 24L34 92M60 24V92M34 58H86" stroke="#b08a5a" stroke-width="1.4"/><circle cx="60" cy="58" r="11.5" fill="#fffaf0" stroke="${accent}" stroke-width="5"/></g><path d="M52 92Q40 108 54 116T46 140" stroke="#7a4a2a" stroke-width="1.8" fill="none"/>`

const roofed = (roof: string, x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})">${hanok(roof, '#f1e2c4', true)}</g>`

// ---------- card fronts ----------
const BG: Record<string, string> = { snowflake: '#fbe2a6', sled: '#bcdcec', house: '#f7c65a', snowman: '#e2574a', tree: '#fbd37c', cookie: '#b92f2b' }
export const templateBg = (id: string): string => BG[id] || '#fbe2a6'
export function motifArt(id: string, accent: string, seed = 1): string {
  accent = esc(accent)
  switch (id) {
    case 'snowflake':
      return `<path d="M18 126Q40 96 52 78T96 28M52 78Q34 66 28 44M66 62Q88 66 100 58" stroke="#6b3f2e" stroke-width="5" fill="none" stroke-linecap="round"/>${blossom(28, 44, 1.25, accent)}${blossom(56, 74, 1.4, accent)}${blossom(98, 58, 1.1, accent)}${blossom(92, 32, 1.35, accent)}${blossom(70, 50, 0.9, '#ef7a68')}<circle cx="42" cy="62" r="4" fill="${accent}"/><circle cx="80" cy="66" r="3.6" fill="${accent}"/><circle cx="36" cy="100" r="4" fill="${accent}"/>`
    case 'sled':
      return kite(accent)
    case 'house':
      return roofed('#4d5566', 6, 26, 1.08)
    case 'snowman':
      return sheep(accent)
    case 'tree':
      return `<circle cx="84" cy="44" r="18" fill="#e4483a"/>${tree({ seed: seed * 7 + 3, cx: 56, top: 26, h: 84, w: 84, tiers: 2, density: 0.8, trunkLength: 18 })}`
    case 'cookie':
      return `<g stroke-linecap="round" stroke-linejoin="round"><path d="M48 34q-6 -8 0 -15M62 32q-6 -8 0 -15M76 34q-6 -8 0 -15" stroke="#fbe2a6" stroke-width="3" fill="none" opacity=".8"/><path d="M20 66Q22 108 60 108Q98 108 100 66Z" fill="#fffaf0" stroke="#8a5a3a" stroke-width="2.4"/><path d="M46 108H74L78 118H42Z" fill="#fffaf0" stroke="#8a5a3a" stroke-width="2.4"/><ellipse cx="60" cy="66" rx="40" ry="17" fill="#f3e3bd" stroke="#8a5a3a" stroke-width="2.4"/>${[[40, 64], [54, 72], [70, 60], [80, 69], [58, 58]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="5" fill="#ffffff" stroke="#cdb98e" stroke-width="1.6"/>`).join('')}<path d="M44 58l12 5M66 70l12 -4" stroke="${GOLD}" stroke-width="4"/><path d="M52 66l9 -4M72 74l-8 2" stroke="#3f7a4e" stroke-width="3.4"/><path d="M68 64l7 3" stroke="${RED}" stroke-width="3.4"/><path d="M26 84Q60 100 94 84" stroke="${accent}" stroke-width="4" fill="none"/></g>`
  }
  return ''
}
export function motif(id: string, accent: string, seed = 1): string {
  const r = rng(seed + id.length * 17)
  const dots = Array.from({ length: 14 }, () => `<circle cx="${f(r() * 120)}" cy="${f(r() * 120)}" r="${f(0.8 + r() * 1.6)}" fill="#ffffff" opacity="${f(0.5 + r() * 0.5)}"/>`).join('')
  const ground = id === 'cookie' ? `<path d="M-5 114Q60 108 125 114V165H-5Z" fill="#8a2320" filter="url(#crayon)"/>` : `<path d="M-5 132 Q30 122 60 128 T125 126 L125 165 L-5 165Z" fill="${SNOW}" filter="url(#crayon)"/>`
  const m = `<g filter="url(#crayon)">${motifArt(id, accent, seed)}</g>`
  // What stands on the ground is drawn over it.
  const stands = id === 'snowman' || id === 'cookie' || id === 'house'
  return `<svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="160" fill="${templateBg(id)}"/>${dots}${stands ? (id === 'snowman' ? `${ground}<g transform="translate(0 12)">${m}</g>` : ground + m) : m + ground}</svg>`
}

// ---------- stickers ----------
export function sticker(id: string): string {
  const S: Record<string, string> = {
    // 해
    star: `<path d="${Array.from({ length: 12 }, (_, i) => { const a = i * 0.5236; return `M${f(20 + Math.cos(a) * 13)} ${f(20 + Math.sin(a) * 13)}L${f(20 + Math.cos(a) * 17)} ${f(20 + Math.sin(a) * 17)}` }).join('')}" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="20" r="10" fill="#e4483a" stroke="#9c2a20" stroke-width="1.5"/>`,
    // 복주머니
    ribbon: `<path d="M14 6Q17 9 20 6Q23 9 26 6L25 14H15Z" fill="${RED}" stroke="#7a1d16" stroke-width="1.4"/><path d="M15 14Q4 20 6 28Q8 36 20 36Q32 36 34 28Q36 20 25 14Z" fill="${RED}" stroke="#7a1d16" stroke-width="1.6"/><path d="M13 14.5H27M27 14Q33 14 32 21" stroke="${GOLD}" stroke-width="2.8" fill="none" stroke-linecap="round"/><circle cx="20" cy="26" r="5" fill="${GOLD}"/>`,
    // 엽전
    bell: `<circle cx="20" cy="20" r="14" fill="#e0a93a" stroke="#8a6420" stroke-width="2"/><circle cx="20" cy="20" r="10.5" fill="none" stroke="#8a6420" stroke-width="1.2"/><rect x="16" y="16" width="8" height="8" fill="#fffaf0" stroke="#8a6420" stroke-width="1.6"/><path d="M20 11.5v2.5M20 26v2.5M11.5 20h2.5M26 20h2.5" stroke="#8a6420" stroke-width="2"/>`,
    // 매화
    holly: blossom(20, 21, 1.35),
    // 청사초롱
    candle: lantern(20, 19, 0.86),
    // 양
    mitten: `<g transform="translate(.5 -7.5) scale(.34)">${sheep()}</g>`,
    // 윷
    candy: [[-18, 10], [-6, 17], [7, 23.5], [20, 30]].map(([a, x], i) => `<g transform="translate(${x} 20) rotate(${a})"><rect x="-2.9" y="-14" width="5.8" height="28" rx="2.9" fill="${i === 1 ? '#8a5a36' : '#f0d6a4'}" stroke="#6b3f24" stroke-width="1.3"/>${i === 1 ? '' : '<path d="M-1.4 -7l2.8 2.8M1.4 -7l-2.8 2.8M-1.4 -1.4l2.8 2.8M1.4 -1.4l-2.8 2.8M-1.4 4.2l2.8 2.8M1.4 4.2l-2.8 2.8" stroke="#6b3f24" stroke-width="1"/>'}</g>`).join(''),
    // 연
    wreath: `<g transform="translate(-4 -3) scale(.4)">${kite(RED)}</g>`,
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><g filter="url(#crayon)">${S[id] || ''}</g></svg>`
}

// ---------- lucky pouch ----------
// 복주머니 for the gift box: `ribbon` is its cord, .lid the gathered mouth above it, which tips open.
const BODY = 'M27 31Q10 38 9 54Q8 74 40 75Q72 74 71 54Q70 38 53 31Z'
const MOUTH = 'M27 32Q23 20 18 13Q25 16 29 10Q34 15 40 9Q46 15 51 10Q55 16 62 13Q57 20 53 32Z'
let uid = 0
export function gift(box: string, ribbon: string, size = 64, seed = 1, art = ''): string {
  box = esc(box); ribbon = esc(ribbon); art = esc(art)
  const id = `pc${++uid}`
  const img = (clip: string) => (art ? `<image href="${art}" x="0" y="0" width="80" height="80" clip-path="url(#${id}${clip})" preserveAspectRatio="none"/>` : '')
  return `<svg viewBox="0 0 80 80" width="${size}" height="${size}" aria-hidden="true">${art ? `<defs><clipPath id="${id}b"><path d="${BODY}"/></clipPath><clipPath id="${id}l"><path d="${MOUTH}"/></clipPath></defs>` : ''}<g transform="rotate(${base.giftTilt(seed)} 40 50)" stroke-linecap="round" stroke-linejoin="round">
    <g filter="url(#crayon)"><path d="${BODY}" fill="${box}" stroke="${INK}" stroke-width="2"/>
    <path d="M31 35Q22 40 19 48M49 35Q58 40 61 48M40 35V41" stroke="${INK}" stroke-width="1.8" fill="none" opacity=".7"/>
    <path d="M15 48Q17 41 23 38" stroke="#ffffff" stroke-width="3" fill="none" opacity=".5"/>
    <circle cx="40" cy="55" r="14" fill="${ribbon}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M34.5 45V52H45.5V45M34.5 48.6H45.5M40 52V56M31.5 56.2H48.5M34.5 60.2H45.5V66" stroke="${box}" stroke-width="1.9" fill="none"/></g>${img('b')}
    <g class="lid"><g filter="url(#crayon)"><path d="${MOUTH}" fill="${box}" stroke="${INK}" stroke-width="2"/>
    <path d="M29 15L33 30M40 14V30M51 15L47 30" stroke="${INK}" stroke-width="1.6" fill="none" opacity=".7"/></g>${img('l')}</g>
    <g filter="url(#crayon)" fill="none" stroke="${ribbon}"><path d="M26 32Q40 36 54 32" stroke-width="4.6"/><path d="M53 32Q64 24 66 31Q65 37 54 33Q64 40 61 50M54 33Q70 38 69 46" stroke-width="2.8"/><path d="M61 50V56M69 46V52" stroke-width="5"/></g>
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
export const ROOFS = ['#4d5566', '#8a3b30', '#5d6b58', '#c08a3e', '#6b4a58', '#3f5f70', '#7a5a44']
const WALLS = ['#f1e2c4', '#ecd9b6', '#f5e9d2', '#e8d3ae']
// The wall keeps art.ts's <rect>, which village.ts repaints on the member's own house.
function hanok(roof: string, wall: string, lit: boolean): string {
  const door = (x: number, w: number) => `<rect x="${x}" y="56" width="${w}" height="24" fill="${lit ? '#ffd978' : '#8f8672'}" stroke="#6b4029" stroke-width="2"/><path d="M${x + w / 2} 56V80M${x + w / 4} 57V79M${x + w * 0.75} 57V79M${x} 64H${x + w}M${x} 72H${x + w}" stroke="#6b4029" stroke-width="1"/>`
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M12 85H88" stroke="#a39a8b" stroke-width="7"/>
    <rect x="20" y="44" width="60" height="38" fill="${wall}" stroke="rgb(0 0 0 / .4)" stroke-width="2"/>
    <path d="M21 48V82M50 48V82M79 48V82M20 51H80" stroke="#8a4a30" stroke-width="3.6"/>
    ${door(26, 19)}${door(55, 19)}
    <path d="M3 41Q18 40 27 21Q50 17 73 21Q82 40 97 41Q93 50 84 50Q50 44 16 50Q7 50 3 41Z" fill="${roof}" stroke="rgb(0 0 0 / .45)" stroke-width="2"/>
    <path d="M33 24Q30 38 22 47M42 23Q41 36 37 45M50 22V45M58 23Q59 36 63 45M67 24Q70 38 78 47" stroke="rgb(0 0 0 / .3)" stroke-width="2" fill="none"/>
    <path d="M26 21Q50 15 74 21" stroke="rgb(0 0 0 / .5)" stroke-width="5" fill="none"/>
    <path d="M25 18Q50 11 75 18M6 39Q17 37 23 28M94 39Q83 37 77 28M38 31Q46 29 54 31" stroke="${SNOW}" stroke-width="4.5" fill="none"/></g>`
}
export function house(seed: number, roof: string, lit = true): string {
  const wall = WALLS[Math.floor(rng(seed)() * 4)]
  return `<svg viewBox="0 0 100 92" aria-hidden="true">${lit ? '<ellipse cx="50" cy="66" rx="46" ry="26" fill="url(#glow)"/>' : ''}<g filter="url(#crayon)">${hanok(esc(roof), wall, lit)}<path d="M6 89Q50 83 94 89" stroke="${SNOW}" stroke-width="5" fill="none" stroke-linecap="round"/></g></svg>`
}

// ---------- decorations of the village and the room ----------
// Over the member's own house.
export const topper = (x: number, y: number, s = 1): string => blossom(x, y, s * 0.95)

// The plaza's pine wears lanterns.
export const plazaDecor = (x: number, y: number): string =>
  `<g filter="url(#crayon)">${lantern(x - 24, y - 26, 0.5)}${lantern(x + 25, y - 34, 0.5)}${lantern(x + 2, y - 60, 0.46)}${lantern(x - 4, y - 6, 0.5)}</g>`

// A folding screen stands where the tree does in the other build, with a pine, a red sun and cranes' clouds painted on it.
export const roomTree = (): string => {
  const x0 = 206, w = 42, y0 = 44, h = 222
  const zig = (i: number) => (i % 2 ? 8 : 0)
  const panel = (i: number) => `M${x0 + i * w} ${y0 + zig(i)}L${x0 + (i + 1) * w} ${y0 + zig(i + 1)}V${y0 + h + zig(i + 1)}L${x0 + i * w} ${y0 + h + zig(i)}Z`
  const four = [0, 1, 2, 3]
  return `<g filter="url(#crayon)">${four.map((i) => `<path d="${panel(i)}" fill="${i % 2 ? '#f3d9a0' : '#fbe7b8'}"/>`).join('')}<circle cx="336" cy="92" r="19" fill="#e4483a"/><path d="M222 84q10 -9 20 0q11 -7 18 3q-19 6 -38 -3M236 126q8 -7 16 0q9 -5 14 3q-16 4 -30 -3" fill="#fffaf0" stroke="#d9b678" stroke-width="1.4"/><path d="M206 252Q250 214 292 238T374 226V272H206Z" fill="#8fb39a"/></g>
    ${treeFine({ seed: 33, cx: 292, top: 92, h: 130, w: 132, tiers: 3, density: 0.8, snow: 0, trunkLength: 26 })}
    <g filter="url(#crayon)" fill="none" stroke-linejoin="round">${four.map((i) => `<path d="${panel(i)}" stroke="#a32a26" stroke-width="6"/><path d="${panel(i)}" stroke="${GOLD}" stroke-width="1.4"/>`).join('')}</g>`
}

// A wooden cart for the sleigh, on the same spot: the load shows above its side.
export const sleighBack = `<path d="M100 250L104 226H232L238 250V276H100Z" fill="#7a4a2c"/><path d="M106 230H230" stroke="#c08a52" stroke-width="4" stroke-linecap="round"/>`
export const sleighFront = `<g stroke-linecap="round" stroke-linejoin="round">
    <path d="M98 268L62 238M98 280L60 250" stroke="#7a4a2c" stroke-width="6"/><path d="M58 236L66 254" stroke="#5a3420" stroke-width="6"/>
    <path d="M92 252H244L236 300H102Z" fill="#c4854a" stroke="#6b3f24" stroke-width="2.6"/>
    <path d="M95 268H241M99 284H238" stroke="#8f5a30" stroke-width="2.4"/><path d="M124 253L128 299M212 253L208 299" stroke="#6b3f24" stroke-width="6"/>
    <path d="M94 252Q168 262 242 252" stroke="${RED}" stroke-width="6" fill="none"/><path d="M104 256l8 12 8 -10M144 259l8 12 8 -11M184 259l8 12 8 -11M222 256l8 12 6 -12" fill="${GOLD}" stroke="#94681a" stroke-width="1.4"/>
    ${[126, 210].map((x) => `<circle cx="${x}" cy="300" r="21" fill="#e9c892" stroke="#5a3420" stroke-width="6"/><path d="M${x} 282V318M${x - 18} 300H${x + 18}M${x - 13} 287L${x + 13} 313M${x + 13} 287L${x - 13} 313" stroke="#5a3420" stroke-width="3"/><circle cx="${x}" cy="300" r="5" fill="${RED}"/>`).join('')}</g>`

// ---------- the home's picture (scripts/tree-images.mjs) ----------
export const homeSun = sun(300, 118, 46)
export const homeFoot = `<g transform="translate(272 404) scale(.92)"><g filter="url(#crayon)">${sheep()}</g></g><g transform="translate(-4 438) scale(.6)"><g filter="url(#crayon)"><g transform="translate(120 0) scale(-1 1)">${sheep(GOLD)}</g></g></g>`

// ---------- icons ----------
const line = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
export const icon: typeof base.icon = {
  ...base.icon,
  tree: line('<path d="M8 7.5c-1.5-3 2-5 4-4 2.5-1 5.5 1 4 4z"/><path d="M4 14.5c-2-3 1-5 3.5-4 2-2 7-2 9 0 2.5-1 5.5 1 3.5 4z"/><path d="M12 7.5c1 1 .5 1.5.5 2M12 14.5c-1 2 .5 4-.5 6.5M9.5 21h5"/>'),
  gift: line('<path d="M9.5 8C5.5 10 4 13 4 15.5 4 19 7.5 21 12 21s8-2 8-5.5c0-2.5-1.5-5.5-5.5-7.5z"/><path d="M9.5 8C9 6 8 4.5 7 3.5c2 .5 2.5 0 3-1 1.5 1.5 2.5 1.5 4 0 .5 1 1 1.5 3 1-1 1-2 2.5-2.5 4.5M8.5 8h7"/><circle cx="12" cy="14.5" r="2"/>'),
}
