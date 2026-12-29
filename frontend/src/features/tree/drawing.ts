import { brushStroke, defs, motif, rng } from '../../design/art'
import { isHex } from '../../design/penColors'
import { cardTemplate, draftFrom, type StoredTemplate } from './card'
import { parseStickers, type CardSticker } from './stickers'

// A point is a fraction of the card's width and height, so a stroke repaints at any size.
export type Point = [number, number]
export type Tool = 'crayon' | 'pen' | 'eraser'
export type PenSize = 0 | 1 | 2
export type Pen = { tool: Tool; color: string; size: PenSize }
export type Stroke = Pen & { seed: number; points: Point[] }
// "모두 지우기" is a step of its own, so 되돌리기 brings back what it wiped.
export type Step = Stroke | { clear: true }
export type History = { done: Step[]; undone: Step[] }

export const TOOLS: readonly { id: Tool; label: string }[] = [
  { id: 'crayon', label: '크레파스' },
  { id: 'pen', label: '펜' },
  { id: 'eraser', label: '지우개' },
]

export const PALETTE: readonly { color: string; label: string }[] = [
  { color: '#f3f6fa', label: '눈' },
  { color: '#f2c46d', label: '금색' },
  { color: '#d9383a', label: '빨강' },
  { color: '#ec9ab0', label: '분홍' },
  { color: '#5fa87a', label: '연두' },
  { color: '#1f5a42', label: '전나무' },
  { color: '#7fb3d9', label: '하늘' },
  { color: '#1b2433', label: '먹' },
]

// The card editor's pen palette on this device; it starts as PALETTE.
export const PEN_COLORS_KEY = 'card-pen-palette'

export const PEN_SIZES: readonly { size: PenSize; label: string; dot: number }[] = [
  { size: 0, label: '가늘게', dot: 5 },
  { size: 1, label: '보통', dot: 9 },
  { size: 2, label: '굵게', dot: 15 },
]

// Line widths on a card 240px wide.
const WIDTH: Record<Tool, [number, number, number]> = { crayon: [4, 8, 14], pen: [2.5, 5, 9], eraser: [10, 18, 30] }

// What lies under the strokes. saved: the picture the card already has, when editing one.
export type DrawBase = 'template' | 'night' | 'snow' | 'kraft' | 'saved'

export const DRAW_BASES: readonly { id: Exclude<DrawBase, 'saved'>; label: string }[] = [
  { id: 'template', label: '카드 그림' },
  { id: 'night', label: '밤하늘' },
  { id: 'snow', label: '눈밭' },
  { id: 'kraft', label: '크라프트' },
]

// A base that came back from JSON; anything unknown is the template.
export const parseBase = (value: unknown): DrawBase =>
  value === 'saved' ? 'saved' : (DRAW_BASES.find((b) => b.id === value)?.id ?? 'template')

export const NO_HISTORY: History = { done: [], undone: [] }

export const addStep = ({ done }: History, step: Step): History => ({ done: [...done, step], undone: [] })

export const undo = (h: History): History =>
  h.done.length ? { done: h.done.slice(0, -1), undone: [...h.undone, h.done.at(-1)!] } : h

export const redo = (h: History): History =>
  h.undone.length ? { done: [...h.done, h.undone.at(-1)!], undone: h.undone.slice(0, -1) } : h

// The strokes still on the card: those after the last "모두 지우기".
export const liveStrokes = (steps: readonly Step[]): Stroke[] =>
  steps.slice(steps.findLastIndex((s) => 'clear' in s) + 1) as Stroke[]

// What saving does with the front: none leaves the template, keep leaves the stored picture, new uploads one.
export function pictureChange(base: DrawBase, steps: readonly Step[]): 'none' | 'keep' | 'new' {
  if (liveStrokes(steps).length) return 'new'
  return base === 'template' ? 'none' : base === 'saved' ? 'keep' : 'new'
}

const isPoint = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && n >= 0 && n <= 1)

// Steps that left the app as JSON (the draft carried through the Kakao consent trip) and came back.
export function parseSteps(json: unknown): Step[] {
  if (!Array.isArray(json)) return []
  return json.flatMap((s: unknown): Step[] => {
    if (typeof s !== 'object' || s === null) return []
    if ('clear' in s) return [{ clear: true }]
    const { tool, color, size, seed, points } = s as Record<string, unknown>
    const pen = TOOLS.find((t) => t.id === tool)
    const width = PEN_SIZES.find((p) => p.size === size)
    return pen && isHex(color) && width && typeof seed === 'number' && Array.isArray(points) && points.length > 0 && points.every(isPoint)
      ? [{ tool: pen.id, color, size: width.size, seed, points }]
      : []
  })
}

// Everything the editor holds that a save writes. steps are the strokes drawn in this visit; a picture the card
// already has is the 'saved' base under them.
export type CardDraft = { template: StoredTemplate; letter: string; stickers: CardSticker[]; base: DrawBase; steps: Step[] }

// The draft the editor passed along as router state when 권한 허용 left for Kakao mid-save. It went through JSON on
// the way back, so every part is read again.
export function carriedDraft(state: unknown): CardDraft | null {
  const draft: unknown = typeof state === 'object' && state !== null && 'draft' in state ? state.draft : null
  if (typeof draft !== 'object' || draft === null) return null
  const { template, letter, stickers, base, steps } = draft as Record<string, unknown>
  if (typeof template !== 'string' || typeof letter !== 'string') return null
  return { template, letter, stickers: parseStickers(stickers), base: parseBase(base), steps: parseSteps(steps) }
}

type StoredCard = { template: StoredTemplate; letter: string; stickers: CardSticker[]; drawingPath: string | null }

// What the editor opens with: the carried draft, else the card as stored, else a blank card. A draft that builds on
// a saved picture falls back to the template when the card has none (the draft was carried to another card).
export function firstDraft(card: StoredCard | null, carried: CardDraft | null): CardDraft {
  const draft: CardDraft = carried ?? {
    ...draftFrom(card),
    stickers: card?.stickers ?? [],
    base: card?.drawingPath ? 'saved' : 'template',
    steps: [],
  }
  return draft.base === 'saved' && !card?.drawingPath ? { ...draft, base: 'template' } : draft
}

// grain 0 leaves the paper flat.
const paper = (fill: string, grain: number, extra = '') =>
  `<svg viewBox="0 0 120 160" preserveAspectRatio="none" aria-hidden="true">${grain ? `<defs><filter id="pg-${fill.slice(1)}"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${grain} 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>` : ''}<rect width="120" height="160" fill="${fill}"/>${grain ? `<rect width="120" height="160" fill="${fill}" filter="url(#pg-${fill.slice(1)})"/>` : ''}${extra}</svg>`

const stars = () =>
  Array.from({ length: 16 }, (_, i) => {
    const r = rng(90 + i)
    return `<circle cx="${(r() * 120).toFixed(1)}" cy="${(r() * 160).toFixed(1)}" r="${(0.5 + r() * 1.2).toFixed(1)}" fill="#f3f6fa" opacity=".55"/>`
  }).join('')

// flat: the colour the grainy paper averages to, measured off its export, so a flat copy keeps the strokes' contrast.
const PAPERS = {
  night: { fill: '#142238', grain: 0.35, flat: '#111c2e' },
  snow: { fill: '#eef2f7', grain: 0.12, flat: '#e0e4e8' },
  kraft: { fill: '#c9a27a', grain: 0.3, flat: '#ab8a68' },
} as const

// A template's art. Drawing one takes a phone tens of milliseconds and a house shows it on up to 30 cards, so each is
// drawn once.
const templates = new Map<string, string>()
export function templateArt(id: string, accent: string): string {
  const art = templates.get(id) ?? motif(id, accent, 4)
  templates.set(id, art)
  return art
}

// The base as an SVG string, for <Art>. grain false is the base renderDrawing stores, the paper flat: noise does not
// compress, so baked in it made a one-stroke picture about 470 kB. A saved picture gets PaperGrain drawn over it.
export function baseArt(base: Exclude<DrawBase, 'saved'>, template: StoredTemplate, grain = true): string {
  if (base !== 'template') {
    const p = PAPERS[base]
    const extra = base === 'night' ? stars() : ''
    return grain ? paper(p.fill, p.grain, extra) : paper(p.flat, 0, extra)
  }
  const { id, accent } = cardTemplate(template)
  return templateArt(id, accent)
}

// Fixed paper tooth: the same spots stay bare under every crayon stroke, like real paper.
const tooth = (x: number, y: number) => {
  let h = Math.imul((x | 0) * 374761393 + (y | 0) * 668265263, 1274126177)
  h ^= h >>> 13
  return ((h >>> 0) % 1000) / 1000
}

// One segment of a stroke on a canvas W by H. random is the stroke's own generator, carried from segment to segment.
export function paintSegment(ctx: CanvasRenderingContext2D, pen: Pen, a: Point, b: Point, W: number, H: number, random: () => number) {
  const k = W / 240
  const wd = WIDTH[pen.tool][pen.size] * k
  if (pen.tool !== 'crayon') {
    ctx.globalCompositeOperation = pen.tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = pen.color
    ctx.lineWidth = wd
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.moveTo(a[0] * W, a[1] * H)
    ctx.lineTo(b[0] * W, b[1] * H)
    ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'
    return
  }
  // Waxy grains scattered across the stroke's width, with gaps where the paper tooth is high.
  const x0 = a[0] * W, y0 = a[1] * H, x1 = b[0] * W, y1 = b[1] * H
  if (brushStroke) return brushStroke(ctx, x0, y0, x1, y1, wd, pen.color, random)
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (0.9 * k)))
  ctx.fillStyle = pen.color
  for (let i = 0; i < n; i++) {
    const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t
    const dots = Math.round(4 + wd * 0.9)
    for (let d = 0; d < dots; d++) {
      const ang = random() * 6.283, rad = (wd / 2) * Math.sqrt(random())
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad
      const edge = rad / (wd / 2)
      if (tooth(x / k, y / k) < 0.18 + edge * 0.35) continue
      ctx.globalAlpha = 0.5 + random() * 0.45 - edge * 0.2
      ctx.fillRect(x - 0.6 * k, y - 0.6 * k, (0.9 + random() * 0.9) * k, (0.9 + random() * 0.9) * k)
    }
  }
  ctx.globalAlpha = 1
}

// A tap leaves a dot: one point paints as a segment too short to see as a line.
export const dotEnd = ([x, y]: Point): Point => [x + 0.0005, y]

export function paintAll(ctx: CanvasRenderingContext2D, W: number, H: number, steps: readonly Step[]) {
  ctx.clearRect(0, 0, W, H)
  for (const stroke of liveStrokes(steps)) {
    const random = rng(stroke.seed)
    const p = stroke.points
    if (p.length === 1) paintSegment(ctx, stroke, p[0], dotEnd(p[0]), W, H, random)
    for (let i = 1; i < p.length; i++) paintSegment(ctx, stroke, p[i - 1], p[i], W, H, random)
  }
}

export const DRAWING_MAX_BYTES = 2 * 1024 * 1024

// The stored PNG's size in pixels: the card's 3:4, small enough that even incompressible pixels fit the bucket's 2MB.
export const exportSize = (width = 480): { width: number; height: number } => ({ width, height: Math.round((width * 4) / 3) })

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('drawing base did not load'))
    img.src = src
  })

// An SVG shown as an image cannot reach the page's filter defs, so it carries its own copy.
const svgImage = (svg: string, width: number, height: number) =>
  loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      svg.replace(/^<svg ([^>]*)>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" $1>${defs}`),
    )}`,
  )

// WebP at 0.9 is about a fifth of the PNG (136 KB to 28 KB for a real card) and shows no change after three edits,
// each of which decodes and encodes it again. A browser without a WebP encoder (Safari before 16.4) returns a PNG.
const DRAWING_QUALITY = 0.9

// The picture that replaces the template: the base with the strokes on it, flattened. The strokes are painted on a
// layer of their own first so the eraser removes strokes and not the base. base: an SVG string, or the stored PNG.
export async function renderDrawing(base: string | Blob, steps: readonly Step[]): Promise<Blob> {
  const { width, height } = exportSize()
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const layer = Object.assign(document.createElement('canvas'), { width, height })
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(typeof base === 'string' ? await svgImage(base, width, height) : await createImageBitmap(base), 0, 0, width, height)
  paintAll(layer.getContext('2d')!, width, height, steps)
  ctx.drawImage(layer, 0, 0)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('drawing export failed'))), 'image/webp', DRAWING_QUALITY),
  )
}
