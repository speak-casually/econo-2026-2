import { useEffect, useRef, useState, type PointerEvent } from 'react'

// A canvas to draw on with a finger or a pen. It keeps nothing but what is painted, so give it a new key to
// start over. After each stroke it hands back the whole picture as a PNG, transparent where nothing is drawn, so
// it lies over a face or a letter. initialUrl is painted first, to carry on a drawing already made; a picture that
// cannot be read (a host without CORS) leaves the canvas blank.
export function DrawingPad({
  width,
  height,
  color,
  lineWidth = 4,
  initialUrl,
  onDraw,
  label,
  className = '',
  disabled = false,
}: {
  width: number
  height: number
  color: string
  lineWidth?: number
  initialUrl?: string | null
  onDraw(png: Blob): void
  label: string
  className?: string
  disabled?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const down = useRef(false)
  // Painted once per pad; later URLs come from this pad's own strokes and must not be painted over them.
  const [first] = useState(initialUrl)

  useEffect(() => {
    if (!first) return
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    let stale = false
    const image = new Image()
    // Without this, a picture from another origin would taint the canvas and the PNG could not be read back.
    image.crossOrigin = 'anonymous'
    image.onload = () => !stale && ctx.drawImage(image, 0, 0, el.width, el.height)
    image.src = first
    return () => {
      stale = true
    }
  }, [first])

  function point(e: PointerEvent<HTMLCanvasElement>): [number, number] {
    const el = e.currentTarget
    const r = el.getBoundingClientRect()
    return [((e.clientX - r.left) * el.width) / r.width, ((e.clientY - r.top) * el.height) / r.height]
  }

  function start(e: PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx || disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    down.current = true
    ctx.lineWidth = lineWidth
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    const [x, y] = point(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    // A tap leaves a dot.
    ctx.lineTo(x + 0.01, y)
    ctx.stroke()
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!down.current) return
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx) return
    const [x, y] = point(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  function end(e: PointerEvent<HTMLCanvasElement>) {
    if (!down.current) return
    down.current = false
    e.currentTarget.toBlob((png) => png && onDraw(png), 'image/png')
  }

  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      aria-label={label}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={`max-w-full touch-none ${className}`}
    />
  )
}
