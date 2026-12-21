import { useLayoutEffect, useRef } from 'react'
import { defs } from './art'

// Finer than 1.5 the crayon looks the same and takes longer to paint. A canvas keeps 4 bytes a pixel, and iOS draws none
// past 16 million.
const scaleFor = (w: number, h: number) => Math.min(1.5, Math.sqrt(6e6 / (w * h)))

// Recently painted bitmaps kept in LRU order so switching back to a screen or group paints nothing.
const PAINT_CACHE_MAX = 6
const painted = new Map<string, HTMLCanvasElement>()

function cachedCanvas(svg: string): HTMLCanvasElement | undefined {
  const hit = painted.get(svg)
  if (!hit) return undefined
  painted.delete(svg)
  painted.set(svg, hit)
  return hit
}

function rememberCanvas(svg: string, canvas: HTMLCanvasElement): void {
  if (painted.has(svg)) painted.delete(svg)
  painted.set(svg, canvas)
  if (painted.size > PAINT_CACHE_MAX) {
    const oldest = painted.keys().next().value
    if (oldest !== undefined) painted.delete(oldest)
  }
}

// Ready for Painted to show at once. Nothing to do for a picture already painted recently.
export async function paint(svg: string, w: number, h: number): Promise<HTMLCanvasElement> {
  const hit = cachedCanvas(svg)
  if (hit) return hit
  const scale = scaleFor(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const img = new Image()
  // A picture of its own cannot reach the page's filters, so it carries a copy.
  const file = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${w} ${h}">${defs}${svg}</svg>`
  const url = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }))
  try {
    img.src = url
    await img.decode()
    const draw = () => canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    draw()
    // The browser may drop what a canvas holds, such as when its graphics process restarts, and hands it back empty.
    canvas.addEventListener('contextrestored', draw)
  } finally {
    URL.revokeObjectURL(url)
  }
  rememberCanvas(svg, canvas)
  return canvas
}

// Art that stands still, painted once into a bitmap. As live SVG, a big drawing has thousands of elements and dozens
// of crayon filters, and a phone goes through them all again on every tap anywhere on the screen. svg is the inside of
// an <svg> of w by h: our own markup, as for Art.
export function Painted({ svg, w, h, className }: { svg: string; w: number; h: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  // Before the screen shows: a picture painted ahead comes in together with what is drawn around it.
  useLayoutEffect(() => {
    const el = host.current!
    let gone = false
    const show = (canvas: HTMLCanvasElement, immediate = false) => {
      // Only a newly painted first picture fades in: a cached one or an update must not blink.
      canvas.style.animation = immediate || el.firstChild ? 'none' : ''
      el.replaceChildren(canvas)
    }
    const hit = cachedCanvas(svg)
    if (hit) return show(hit, true)
    paint(svg, w, h).then(
      (canvas) => {
        if (!gone) show(canvas)
      },
      (e) => {
        console.error('picture not painted', e)
        // Slow, but there.
        if (!gone) el.innerHTML = `<svg viewBox="0 0 ${w} ${h}">${svg}</svg>`
      },
    )
    return () => {
      gone = true
    }
  }, [svg, w, h])
  return <div ref={host} className={className} style={{ aspectRatio: `${w} / ${h}` }} aria-hidden="true" />
}
