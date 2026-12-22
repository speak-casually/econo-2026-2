import { rng } from '../../design/art'

// The drawing on a gift box. Points are fractions of the 80x80 box art, so a drawing repaints at any size.
// ponytail: features/tree has a near copy of this model for card drawings; merge the two when either changes again.
export type Tool = 'crayon' | 'pen' | 'eraser'
export type Point = [number, number]
export type Line = { tool: Tool; c: string; size: number; seed: number; p: Point[] }
// clear wipes everything before it and stays in the list, so undo brings the drawing back.
export type Stroke = Line | { clear: true }

export const PALETTE: readonly [hex: string, label: string][] = [
  ['#f3f6fa', '눈'],
  ['#f2c46d', '금색'],
  ['#d9383a', '빨강'],
  ['#ec9ab0', '분홍'],
  ['#5fa87a', '연두'],
  ['#1f5a42', '전나무'],
  ['#7fb3d9', '하늘'],
  ['#1b2433', '먹'],
]

// The pen palette starts as PALETTE; the user can change any color in it and add more, up to 12.
export const PEN_COLORS_MAX = 12

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

// at is the color being changed; null adds a new one unless it is already kept or the palette is full.
export const keepColor = (colors: readonly string[], hex: string, at: number | null): string[] =>
  at !== null ? colors.map((c, i) => (i === at ? hex : c))
  : colors.includes(hex) || colors.length >= PEN_COLORS_MAX ? [...colors]
  : [...colors, hex]

// The mixer works in hue 0-359, saturation and lightness 0-100.
export type Hsl = [h: number, s: number, l: number]

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return [0, 0, Math.round(l * 100)]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)]
}

export function hslToHex([h, s, l]: Hsl): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export const PEN_COLORS_KEY = 'gift-pen-palette'
const DEFAULT_COLORS = PALETTE.map(([hex]) => hex)

// The palette as the user left it on this device, or the default 8 colors.
export function readPenColors(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(PEN_COLORS_KEY) ?? 'null')
    const colors = Array.isArray(kept) ? kept.filter(isHex).slice(0, PEN_COLORS_MAX) : []
    return colors.length ? colors : DEFAULT_COLORS
  } catch {
    return DEFAULT_COLORS
  }
}

export const TOOLS: readonly [Tool, string][] = [
  ['crayon', '크레파스'],
  ['pen', '펜'],
  ['eraser', '지우개'],
]

// Line widths at a 240px wide surface, by size 0-2.
const WIDTH: Record<Tool, readonly number[]> = { crayon: [4, 8, 14], pen: [2.5, 5, 9], eraser: [10, 18, 30] }

const isLine = (s: Stroke): s is Line => !('clear' in s)

// What is still on the box: the lines after the last clear.
export function live(strokes: readonly Stroke[]): Line[] {
  const cut = strokes.findLastIndex((s) => !isLine(s))
  return strokes.slice(cut + 1).filter(isLine)
}

// A clear also wipes the drawing the box was saved with.
export const wiped = (strokes: readonly Stroke[]): boolean => strokes.some((s) => !isLine(s))

export type Sketch = { strokes: Stroke[]; redo: Stroke[] }

export const drawStroke = ({ strokes }: Sketch, stroke: Stroke): Sketch => ({ strokes: [...strokes, stroke], redo: [] })

export const undoStroke = ({ strokes, redo }: Sketch): Sketch =>
  strokes.length ? { strokes: strokes.slice(0, -1), redo: [...redo, strokes.at(-1)!] } : { strokes, redo }

export const redoStroke = ({ strokes, redo }: Sketch): Sketch =>
  redo.length ? { strokes: [...strokes, redo.at(-1)!], redo: redo.slice(0, -1) } : { strokes, redo }

// Strokes come back from localStorage, so check the shape before painting them.
export const isStrokes = (value: unknown): value is Stroke[] =>
  Array.isArray(value) &&
  value.every((s: Partial<Line> & { clear?: unknown }) =>
    typeof s !== 'object' || s === null ? false
    : s.clear === true ? true
    : typeof s.tool === 'string' && Object.hasOwn(WIDTH, s.tool) &&
      isHex(s.c) &&
      [0, 1, 2].includes(s.size as number) &&
      typeof s.seed === 'number' &&
      Array.isArray(s.p) && s.p.every((p) => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number'),
  )

// The box art is tilted around (40, 50) of 80; the canvas tilts with it, so a pointer position is turned back
// before it becomes a point on the box.
export function stagePoint(clientX: number, clientY: number, box: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, tiltDeg: number): Point {
  const t = (-tiltDeg * Math.PI) / 180
  const ox = box.left + box.width * 0.5
  const oy = box.top + box.height * 0.625
  const dx = clientX - ox
  const dy = clientY - oy
  const x = dx * Math.cos(t) - dy * Math.sin(t) + ox
  const y = dx * Math.sin(t) + dy * Math.cos(t) + oy
  const unit = (n: number) => Math.min(1, Math.max(0, n))
  return [unit((x - box.left) / box.width), unit((y - box.top) / box.height)]
}

// Fixed paper tooth: the same spots stay bare under every crayon stroke, like real paper.
function tooth(x: number, y: number): number {
  let h = Math.imul((x | 0) * 374761393 + (y | 0) * 668265263, 1274126177)
  h ^= h >>> 13
  return ((h >>> 0) % 1000) / 1000
}

// One segment of a line on a size x size surface. random is the line's own generator (rng(line.seed)), carried
// from segment to segment so a line repaints the same grains every time.
export function paintSegment(ctx: CanvasRenderingContext2D, line: Line, a: Point, b: Point, size: number, random: () => number) {
  const k = size / 240
  const width = WIDTH[line.tool][line.size] * k
  if (line.tool !== 'crayon') {
    ctx.globalCompositeOperation = line.tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = line.c
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.moveTo(a[0] * size, a[1] * size)
    ctx.lineTo(b[0] * size, b[1] * size)
    ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'
    return
  }
  const [x0, y0, x1, y1] = [a[0] * size, a[1] * size, b[0] * size, b[1] * size]
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (0.9 * k)))
  const dots = Math.round(4 + width * 0.9)
  ctx.fillStyle = line.c
  for (let i = 0; i < steps; i++) {
    const cx = x0 + ((x1 - x0) * i) / steps
    const cy = y0 + ((y1 - y0) * i) / steps
    for (let d = 0; d < dots; d++) {
      const angle = random() * 6.283
      const radius = (width / 2) * Math.sqrt(random())
      const x = cx + Math.cos(angle) * radius
      const y = cy + Math.sin(angle) * radius
      const edge = radius / (width / 2)
      if (tooth(x / k, y / k) < 0.18 + edge * 0.35) continue
      ctx.globalAlpha = 0.5 + random() * 0.45 - edge * 0.2
      ctx.fillRect(x - 0.6 * k, y - 0.6 * k, (0.9 + random() * 0.9) * k, (0.9 + random() * 0.9) * k)
    }
  }
  ctx.globalAlpha = 1
}

// A tap is a line of one point; it paints as a dot.
export const dotEnd = (p: Point): Point => [p[0] + 0.0005, p[1]]

// The whole drawing: the saved picture unless a clear wiped it, then the live lines.
export function paintFace(ctx: CanvasRenderingContext2D, size: number, strokes: readonly Stroke[], base: CanvasImageSource | null) {
  ctx.clearRect(0, 0, size, size)
  if (base && !wiped(strokes)) ctx.drawImage(base, 0, 0, size, size)
  for (const line of live(strokes)) {
    const random = rng(line.seed)
    if (line.p.length === 1) paintSegment(ctx, line, line.p[0], dotEnd(line.p[0]), size, random)
    for (let i = 1; i < line.p.length; i++) paintSegment(ctx, line, line.p[i - 1], line.p[i], size, random)
  }
}

// Only the wrapping takes paint: the body and the lid of the 80x80 box.
export function clipToWrapping(ctx: CanvasRenderingContext2D, size: number) {
  const k = size / 80
  ctx.beginPath()
  ctx.rect(14 * k, 36 * k, 52 * k, 38 * k)
  ctx.rect(10 * k, 26 * k, 60 * k, 12 * k)
  ctx.clip()
}

export const FACE_PX = 320

// The drawing as it is stored, or null when the box has none (never drawn, or cleared).
export function faceCanvas(strokes: readonly Stroke[], base: CanvasImageSource | null): HTMLCanvasElement | null {
  if (live(strokes).length === 0 && (!base || wiped(strokes))) return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = FACE_PX
  paintFace(canvas.getContext('2d')!, FACE_PX, strokes, base)
  return canvas
}
