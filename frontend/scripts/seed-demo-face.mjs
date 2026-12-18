// Puts the one demo box drawing into the worktree stack's gift-faces bucket, where SQL cannot put a file:
//
//   node scripts/seed-demo-face.mjs
//
// <test_result>/demo-seed/group.sql points 민지's box in 산타's house at this path. Signed in as admin@local.test
// (산타), the owner Storage records for it. Run again to replace the file with the same picture.
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { createClient } from '@supabase/supabase-js'

// Box drawings sit at the bucket root as <uuid>.png, a name that does not say who drew them (BE-17).
const PATH = 'd3000000-0000-4000-8000-00000000face.png'
const SIZE = 160

// The box art is 80 by 80 and the wrapping is its lower middle, so the picture is drawn there at twice the size.
const px = new Uint8Array(SIZE * SIZE * 4)
function dot(cx, cy, r, [red, green, blue]) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue
      px.set([red, green, blue, 255], (y * SIZE + x) * 4)
    }
}
function line(points, r, color) {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i]
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay))
    for (let s = 0; s <= steps; s++) dot(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps, r, color)
  }
}
const SNOW = [243, 246, 250], GOLD = [246, 207, 122]
line([[34, 136], [46, 120], [58, 136], [70, 120]], 2.5, GOLD)
line([[92, 120], [104, 136], [116, 120], [128, 136]], 2.5, GOLD)
for (const [x, y, r] of [[38, 88], [56, 100], [44, 108], [100, 86], [118, 98], [108, 108], [124, 82]].map((p) => [...p, 3])) dot(x, y, r, SNOW)
line([[36, 62], [62, 62]], 2, SNOW)
line([[98, 62], [124, 62]], 2, SNOW)

const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
const crc = (buf) => (buf.reduce((c, b) => crcTable[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc(body), body.length + 4)
  return out
}
const header = Buffer.alloc(13)
header.writeUInt32BE(SIZE, 0)
header.writeUInt32BE(SIZE, 4)
header.set([8, 6, 0, 0, 0], 8)
const rows = Buffer.alloc(SIZE * (SIZE * 4 + 1))
for (let y = 0; y < SIZE; y++) Buffer.from(px.buffer, y * SIZE * 4, SIZE * 4).copy(rows, y * (SIZE * 4 + 1) + 1)
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.loadEnvFile(join(frontend, '.env.local'))
if (!/:55321/.test(process.env.VITE_SUPABASE_URL ?? '')) throw new Error(`refusing to run: ${process.env.VITE_SUPABASE_URL} is not the worktree stack on 55321`)
const client = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const signedIn = await client.auth.signInWithPassword({ email: 'admin@local.test', password: 'password123' })
if (signedIn.error) throw new Error(`sign-in failed: ${signedIn.error.message}`)
const { error } = await client.storage.from('gift-faces').upload(PATH, png, { contentType: 'image/png', upsert: true })
if (error) throw new Error(`upload failed: ${error.message}`)
console.log(`uploaded gift-faces/${PATH} (${png.length} bytes)`)
