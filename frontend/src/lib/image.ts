// Scales (w, h) down so the longer edge is at most maxEdge; never scales up.
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// JPEG at quality 0.85. createImageBitmap applies EXIF orientation, so phone photos stay upright.
export async function resizeImage(file: File, maxEdge: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas 2d unavailable')
    // JPEG has no alpha; paint white so transparent PNGs do not turn black.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.85),
    )
  } finally {
    bitmap.close()
  }
}

// For a picture uploaded to a path of its own ({uid}/{uuid}.ext), so browsers keep it a year without asking the home
// server again. This holds only while no path is written twice: a new picture always goes to a new path, never over
// an old one (no upsert), or browsers would keep showing the old picture.
export const PICTURE_CACHE_SECONDS = '31536000'
