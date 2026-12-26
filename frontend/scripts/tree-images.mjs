import { execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import * as evening from '../src/design/art.ts'
import { seollalArt } from '../toss-theme.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// --light draws the same pictures for the Toss build: Seollal morning (design/seollal.ts, design/light.css).
const light = process.argv.includes('--light')
const outDir = light ? join(root, 'src', 'assets', 'light') : join(root, 'src', 'assets')
mkdirSync(outDir, { recursive: true })

// Through vite, as these import without file extensions and the Toss build swaps the art.
const load = async (file) =>
  (await runnerImport(join(root, 'src', file), { configFile: false, logLevel: 'error', plugins: light ? [seollalArt] : [] })).module
const seollal = light && (await load('design/seollal.ts'))
const { defs, forest, gift, treeFine } = seollal || evening

const trees = forest({ seed: 31, W: 390, G: 500, rows: [['far', 9, 150], ['mid', 6, 190]] })
const main = treeFine({ seed: 1225, cx: 195, top: 66, h: 400, w: 320, tiers: 5, density: 1.35 })
const star = light ? '' : `<g filter="url(#crayon)" transform="translate(195 70)"><circle r="26" fill="url(#glow)"/><path d="M0 -17l4.6 10 11 1-8.2 7.4 2.4 10.8L0 6.6-9.8 12.2-7.4 1.4-15.6-6l11-1z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1.5" stroke-linejoin="round"/></g>`
const glow = `<ellipse cx="195" cy="300" rx="190" ry="230" fill="url(#glow)" opacity=".55"/>`
const gifts = (
  light
    ? [
        ['#b3392d', '#d6a03a', 122, 486, 54],
        ['#d6a03a', '#b3392d', 252, 490, 48],
        ['#b3392d', '#fbf5e7', 218, 500, 36],
        ['#4f7358', '#d6a03a', 86, 498, 36],
      ]
    : [
        ['#c63428', '#f2c94c', 120, 470, 46],
        ['#1b5e43', '#faf6ee', 248, 474, 40],
        ['#233d5a', '#e6b84c', 278, 480, 34],
        ['#7a2e46', '#f2d0a4', 92, 486, 30],
      ]
)
  .map(([b, r, x, y, s], k) => `<g transform="translate(${x - s / 2} ${y - s * 0.85})">${gift(b, r, s, k + 3).replace('<svg ', '<svg overflow="visible" ')}</g>`)
  .join('')
const drift = `<path d="M0 492Q60 470 130 486T260 480T390 488V570H0Z" fill="${light ? '#fbf5e7' : '#dfe7f1'}" filter="url(#crayon)"/><path d="M0 506Q90 494 200 504T390 500" stroke="${light ? '#d8cbb0' : '#c6d2e1'}" stroke-width="3" fill="none" filter="url(#crayon)"/>`

// The sun behind the pine and the sheep at its foot.
const sun = light ? seollal.homeSun : ''
const foot = light ? seollal.homeFoot : ''

const MOBILE_BG = light
  ? 'linear-gradient(180deg, #ecdcb8 0%, #f5ead0 50%, #fbf5e7 100%)'
  : 'radial-gradient(120% 70% at 50% 70%, #23324d 0%, #111b2e 55%, #0a1120 100%)'

const TARGETS = [
  { file: 'tree-mobile.webp', w: 390, h: 560, dpr: 2, quality: 80, bg: MOBILE_BG, svg: `${sun}${trees}${glow}${main}${star}${drift}${foot}${gifts}` },
  { file: 'tree-desktop.webp', w: 390, h: 560, dpr: 1.5, quality: 80, bg: null, svg: `${glow}${main}${star}${foot}${gifts}` },
  { file: 'page-forest.webp', w: 1600, h: 420, dpr: 1, quality: 80, bg: null, svg: forest({ seed: 5, W: 1600, G: 360 }) },
  { file: 'hero-forest.webp', w: 390, h: 380, dpr: 2, quality: 80, bg: null, svg: forest({ seed: 88, W: 390, G: 350, rows: [['far', 10, 110], ['mid', 7, 140], ['near', 3, 170]] }) },
]

// The group home's land, one image per ring count up to a full group of 100.
const village = await load('features/group/village.ts')
for (let n = 1, done = 0; n <= 100; n++) {
  const { svg, W, H, rings } = village.villageLand(n, light ? village.LAND.day : undefined)
  if (rings === done) continue
  done = rings
  // 1.5 looks the same as 2 here at half the bytes; 6 million pixels decode to 24 MB.
  TARGETS.push({ file: `village-${rings}.webp`, w: W, h: H, dpr: Math.min(1.5, Math.sqrt(6e6 / (W * H))), quality: 50, bg: light ? village.LAND.day.floor : null, svg })
}

function findChromeBinary() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH
  try {
    const p = execSync('which google-chrome chromium chromium-browser', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')[0]
    if (p && existsSync(p)) return p
  } catch {}
  const cache = join(homedir(), '.cache', 'ms-playwright')
  if (existsSync(cache)) {
    const dirs = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().reverse()
    for (const d of dirs) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const p = join(cache, d, rel)
        if (existsSync(p)) return p
      }
    }
  }
  return null
}

const chromePath = findChromeBinary()
if (!chromePath) throw new Error('Chrome binary not found; set CHROME_PATH or install Playwright Chromium')

const userDataDir = mkdtempSync(join(tmpdir(), 'tree-images-'))
const proc = spawn(
  chromePath,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${userDataDir}`,
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
)

try {
  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = ''
    const timer = setTimeout(() => reject(new Error(`Chrome launch timeout: ${stderr}`)), 15000)
    proc.stderr.on('data', (c) => {
      stderr += c.toString()
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (m) {
        clearTimeout(timer)
        resolve(m[1])
      }
    })
  })
  const ws = new WebSocket(wsUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', rej)
  })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    const p = m.id && pending.get(m.id)
    if (!p) return
    pending.delete(m.id)
    if (m.error) p.reject(new Error(m.error.message))
    else p.resolve(m.result)
  })
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, { resolve, reject })
      ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    await send('Page.enable', {}, sessionId)
    await send('Runtime.enable', {}, sessionId)
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }, sessionId)
    for (const t of TARGETS) {
      await send('Emulation.setDeviceMetricsOverride', { width: t.w, height: t.h, deviceScaleFactor: t.dpr, mobile: false }, sessionId)
      const bgStyle = t.bg ? `background:${t.bg}` : 'background:transparent'
      const html = `<!doctype html><html><body style="margin:0;width:${t.w}px;height:${t.h}px;overflow:hidden;${bgStyle}">${defs}<svg width="${t.w}" height="${t.h}" viewBox="0 0 ${t.w} ${t.h}" style="display:block">${t.svg}</svg></body></html>`
      await send('Page.setDocumentContent', { frameId: targetId, html }, sessionId)
      await send('Runtime.evaluate', { expression: `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`, awaitPromise: true }, sessionId)
      const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: t.quality }, sessionId)
      const buf = Buffer.from(data, 'base64')
      const out = join(outDir, t.file)
      writeFileSync(out, buf)
      console.log(`wrote ${out} (${(buf.length / 1024).toFixed(1)} KB, ${Math.round(t.w * t.dpr)}x${Math.round(t.h * t.dpr)})`)
    }
    await send('Browser.close')
  } finally {
    ws.close()
  }
} finally {
  if (proc.exitCode === null) proc.kill()
  rmSync(userDataDir, { recursive: true, force: true })
}
