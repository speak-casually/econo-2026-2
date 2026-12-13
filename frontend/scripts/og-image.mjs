// Draws the link preview image (FE-16 og:image, 1200x630) from the design's own art: the evening forest, the home's
// fir with its star and gifts, falling snow and the title. Rerun after the art changes.
//
//   node scripts/og-image.mjs        writes public/og-image.png
import { execSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defs, forest, gift, rng, treeFine } from '../src/design/art.ts'

const W = 1200
const H = 630
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'og-image.png')

const TREE = { cx: 880, top: 92, h: 440, w: 360 }
const star = `<g filter="url(#crayon)" transform="translate(${TREE.cx} ${TREE.top + 4}) scale(1.5)"><circle r="26" fill="url(#glow)"/><path d="M0 -17l4.6 10 11 1-8.2 7.4 2.4 10.8L0 6.6-9.8 12.2-7.4 1.4-15.6-6l11-1z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1.5" stroke-linejoin="round"/></g>`
const gifts = [
  ['#c63428', '#f2c94c', 760, 586, 70],
  ['#1b5e43', '#faf6ee', 980, 590, 62],
  ['#233d5a', '#e6b84c', 1040, 598, 48],
  ['#7a2e46', '#f2d0a4', 712, 600, 44],
]
  .map(([b, r, x, y, s], k) => `<g transform="translate(${x - s / 2} ${y - s * 0.85})">${gift(b, r, s, k + 3).replace('<svg ', '<svg overflow="visible" ')}</g>`)
  .join('')
const fall = rng(1225)
const flakes = Array.from({ length: 90 }, () => {
  const r = 1 + fall() * 2.6
  return `<circle cx="${(fall() * W).toFixed(1)}" cy="${(fall() * H).toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" opacity="${(0.35 + fall() * 0.5).toFixed(2)}"/>`
}).join('')

const scene = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs><radialGradient id="sky" cx="70%" cy="72%" r="85%"><stop offset="0" stop-color="#23324d"/><stop offset=".55" stop-color="#111b2e"/><stop offset="1" stop-color="#0a1120"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  ${forest({ seed: 31, W, G: 590, rows: [['far', 26, 230], ['mid', 15, 270]] })}
  <ellipse cx="${TREE.cx}" cy="330" rx="300" ry="270" fill="url(#glow)" opacity=".6"/>
  ${treeFine({ seed: 1225, ...TREE, tiers: 5, density: 1.35 })}
  ${star}
  <path d="M0 596Q150 572 330 590T700 584T1000 590T1200 586V680H0Z" fill="#dfe7f1" filter="url(#crayon)"/>
  ${gifts}
  ${flakes}
</svg>`

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gaegu:wght@700&family=Nanum+Pen+Script&display=block">
<style>
  html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #0a1120; }
  .title { position: absolute; left: 76px; top: 150px; width: 560px; color: #eef2f7; text-shadow: 0 2px 18px rgb(5 9 18 / .9); }
  h1 { margin: 0; font: 700 84px/1.02 'Gaegu', cursive; letter-spacing: -.01em; }
  p { margin: 22px 0 0; font: 400 46px/1.2 'Nanum Pen Script', cursive; color: #f2c46d; }
</style></head><body>${defs}${scene}
<div class="title"><h1>Christmas Gift<br>For You</h1><p>12/25 12:25, 함께 여는 크리스마스 선물</p></div>
</body></html>`

async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
    return createRequire(join(globalRoot, 'x.js'))('playwright')
  }
}

const { chromium } = await loadPlaywright()
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
await page.setContent(html, { waitUntil: 'networkidle' })
// Google serves each font in unicode-range slices, so check() fails on any unused slice; count loaded faces instead.
const missing = await page.evaluate(async () => {
  await document.fonts.ready
  const loaded = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))
  return ['Gaegu', 'Nanum Pen Script'].filter((family) => !loaded.has(family))
})
if (missing.length) throw new Error(`fonts did not load: ${missing.join(', ')}`)
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: W, height: H } })
await browser.close()
console.log(`wrote ${out}`)
