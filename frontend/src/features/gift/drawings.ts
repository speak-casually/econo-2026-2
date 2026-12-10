import type { GiftDrawing } from './gift'

const isBlobUrl = (url: string | null | undefined): url is string => !!url?.startsWith('blob:')

// A fresh stroke's picture takes the place of the drawing before it, whose local preview is let go.
export function newDrawing(prev: GiftDrawing | null | undefined, png: Blob): GiftDrawing {
  if (isBlobUrl(prev?.url)) URL.revokeObjectURL(prev.url)
  return { status: 'pending', blob: png, url: URL.createObjectURL(png) }
}

export function forgetDrawing(drawing: GiftDrawing | null | undefined): void {
  if (isBlobUrl(drawing?.url)) URL.revokeObjectURL(drawing.url)
}
