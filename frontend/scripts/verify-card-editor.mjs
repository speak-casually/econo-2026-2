// End-to-end check of the card editor's stickers and drawing (FE-15) against local Supabase, in a real browser.
//
//   node scripts/verify-card-editor.mjs        (vite must be up on 5183: `node scripts/shots.mjs card-edit` starts it)
//
// Signs in as user@local.test and edits that user's seed card three times: a drawing with three stickers, a second
// drawing on top of the first, then back to the plain template. After each save it reads the row and the bucket
// straight from Postgres. The card ends as it began; if a step fails, `finally` puts it back.
// The seed card is never deleted (other rows point at it), so the new-card screen is reached by hiding it from the
// editor's "do I have a card" lookup; the real insert is then refused as a duplicate, which checks that screen and
// that the drawing uploaded for it is removed again. Writes shots/app/card-editor__new.png.
import { execFileSync, execSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const APP = 'http://localhost:5183'
const DB = 'supabase_db_econo-design-d'
const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')

async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
    return createRequire(join(globalRoot, 'x.js'))('playwright')
  }
}

const sql = (query) => execFileSync('docker', ['exec', DB, 'psql', '-U', 'postgres', '-At', '-c', query], { encoding: 'utf8' }).trim()
// Back-to-back runs hit the server's per-minute write limit (check_rate_limit) and fail as rate_limited, not as a bug.
sql("delete from public.write_events where user_id = '10000000-0000-0000-0000-000000000002'")

let failed = 0
function check(ok, what, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  [${detail}]` : ''}`)
  if (!ok) failed++
}

process.loadEnvFile(join(frontend, '.env.local'))
if (!(await fetch(APP).then((r) => r.ok, () => false))) throw new Error(`vite is not up on ${APP}; run "node scripts/shots.mjs card-edit" once`)

const stored = {}
const client = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: false,
    storage: { getItem: (k) => stored[k] ?? null, setItem: (k, v) => void (stored[k] = v), removeItem: (k) => void delete stored[k] },
  },
})
const { data: auth, error: authError } = await client.auth.signInWithPassword({ email: 'user@local.test', password: 'password123' })
if (authError) throw new Error(`sign-in failed: ${authError.message}`)
const me = auth.user.id

const cardRow = () => JSON.parse(sql(`select row_to_json(c) from (select id, group_id, house_id, template, letter, stickers, drawing_path from tree_cards where user_id = '${me}') c`))
const objects = () => sql(`select name from storage.objects where bucket_id = 'card-images' and name like '${me}/%' order by name`).split('\n').filter(Boolean)
const objectMeta = (name) => sql(`select metadata ->> 'mimetype' || ' ' || (metadata ->> 'size') from storage.objects where bucket_id = 'card-images' and name = '${name}'`)

const original = cardRow()
const before = objects()
console.log(`card ${original.id} of ${me}: template ${original.template}, ${original.stickers.length} stickers, drawing ${original.drawing_path}`)

const { chromium } = await loadPlaywright()
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.addInitScript((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
  }, stored)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(`threw: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()))

  const editUrl = `${APP}/cards/${original.id}/edit`
  const canvas = page.locator('.edcanvas canvas')
  const stickers = page.locator('.edcanvas .stk')
  const toastText = () => page.locator('.toast').innerText()
  // The canvas repaints on the frame after an undo or clear, so count only once two frames have passed.
  const ink = () =>
    canvas.evaluate(async (c) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 3; i < d.length; i += 4) if (d[i]) n++
      return n
    })
  const openEditor = async () => {
    await page.goto(editUrl, { waitUntil: 'networkidle' })
    await page.locator('.edcanvas').waitFor()
  }
  const save = async () => {
    await page.getByRole('button', { name: '수정하기' }).click()
    await page.waitForURL(`${APP}/cards/${original.id}`)
  }
  // The picture as the public sees it: its size, and whether any pixel is see-through.
  const publicPicture = (path) =>
    page.evaluate(async (url) => {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) return { status: res.status }
      const bitmap = await createImageBitmap(await res.blob())
      const c = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height })
      const ctx = c.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      const d = ctx.getImageData(0, 0, c.width, c.height).data
      let opaque = true
      for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) opaque = false
      return { status: res.status, type: res.headers.get('content-type'), width: bitmap.width, height: bitmap.height, opaque }
    }, `${process.env.VITE_SUPABASE_URL}/storage/v1/object/public/card-images/${path}`)

  await openEditor()

  await page.getByRole('button', { name: '스티커', exact: true }).click()
  for (let i = 0; i < 20; i++) await page.locator('.swatch').nth(i % 8).click()
  check((await stickers.count()) === 20, 'twenty stickers go on the card')
  await page.locator('.swatch').first().click()
  check((await stickers.count()) === 20 && (await toastText()) === '스티커는 20개까지 붙일 수 있어요', 'the twenty-first is refused with the toast', await toastText())

  const box = await page.locator('.edcanvas').boundingBox()
  const at = async (locator) => {
    const b = await locator.boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  // Clear most of the pile with the keyboard, then drag and long-press by finger and by mouse.
  while ((await stickers.count()) > 5) {
    await stickers.last().focus()
    await page.keyboard.press('Delete')
  }
  const cdp = await context.newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const finger = await at(stickers.last())
  await touch('touchStart', finger.x, finger.y)
  for (let i = 1; i <= 6; i++) await touch('touchMove', finger.x + ((box.x + 200 - finger.x) * i) / 6, finger.y + ((box.y + 280 - finger.y) * i) / 6)
  await touch('touchEnd')
  const dropped = await at(stickers.last())
  check(Math.abs(dropped.x - (box.x + 200)) < 2 && Math.abs(dropped.y - (box.y + 280)) < 2, 'a sticker dragged by finger follows it', `${dropped.x - box.x},${dropped.y - box.y}`)
  await touch('touchStart', dropped.x, dropped.y)
  await page.waitForTimeout(750)
  await touch('touchEnd')
  check((await stickers.count()) === 4 && (await toastText()) === '스티커를 뗐어요', 'a finger held on a sticker takes it off', await toastText())
  const from = await at(stickers.last())
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(box.x + 30, box.y + 40, { steps: 5 })
  await page.mouse.up()
  const moved = await at(stickers.last())
  check(Math.abs(moved.x - (box.x + 30)) < 2 && Math.abs(moved.y - (box.y + 40)) < 2, 'a dragged sticker follows the pointer', `${moved.x - box.x},${moved.y - box.y}`)
  await page.mouse.move(moved.x, moved.y)
  await page.mouse.down()
  await page.waitForTimeout(750)
  await page.mouse.up()
  check((await stickers.count()) === 3 && (await toastText()) === '스티커를 뗐어요', 'a long press takes a sticker off', await toastText())
  // Out past the corner: the stored position must stop at the card's edge.
  const corner = await at(stickers.first())
  await page.mouse.move(corner.x, corner.y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width + 60, box.y - 60, { steps: 5 })
  await page.mouse.up()

  await page.getByRole('button', { name: '직접 그리기' }).click()
  check(await page.locator('.drawhint').isVisible(), 'an empty drawing shows the hint')
  await canvas.evaluate((c) => c.addEventListener('pointerdown', (e) => (window.__pointers = [...(window.__pointers ?? []), e.pointerType])))
  await page.mouse.move(box.x + 40, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 200, box.y + 240, { steps: 12 })
  await page.mouse.up()
  const afterMouse = await ink()
  check(afterMouse > 0, 'a mouse stroke leaves ink', `${afterMouse} px`)

  await page.getByRole('button', { name: '빨강' }).click()
  await page.getByRole('button', { name: '굵게' }).click()
  await touch('touchStart', box.x + 60, box.y + 100)
  for (let i = 1; i <= 10; i++) await touch('touchMove', box.x + 60 + i * 12, box.y + 100 + i * 4)
  await touch('touchEnd')
  await page.waitForTimeout(100)
  const afterTouch = await ink()
  const pointers = await page.evaluate(() => window.__pointers)
  check(afterTouch > afterMouse && pointers.join() === 'mouse,touch', 'a finger stroke leaves more ink', `${afterTouch} px, pointers ${pointers}`)

  await page.getByRole('button', { name: '되돌리기' }).click()
  check((await ink()) < afterTouch, 'undo takes the last stroke off')
  await page.getByRole('button', { name: '다시 하기' }).click()
  check((await ink()) > afterMouse, 'redo puts it back')
  await page.getByRole('button', { name: '모두 지우기' }).click()
  check((await ink()) === 0 && (await toastText()) === '모두 지웠어요. 되돌리기로 살릴 수 있어요', 'clear wipes the card and says so', await toastText())
  await page.getByRole('button', { name: '되돌리기' }).click()
  check((await ink()) > afterMouse, 'undo after clear brings the strokes back')
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: '되돌리기' }).click({ force: true }).catch(() => {})
  check((await ink()) === 0 && (await page.getByRole('button', { name: '되돌리기' }).isDisabled()), 'undo stops at an empty card')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '다시 하기' }).click()
  await page.getByRole('button', { name: '되돌리기' }).click()
  check((await ink()) > afterMouse, 'both strokes are back for the save')

  await save()
  const first = cardRow()
  const firstObjects = objects().filter((o) => !before.includes(o))
  check(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/.test(first.drawing_path ?? '') && first.drawing_path.startsWith(`${me}/`), 'the row points at a png in my folder', first.drawing_path)
  check(firstObjects.length === 1 && firstObjects[0] === first.drawing_path, 'the bucket holds exactly that object', `${firstObjects}`)
  check(/^image\/png \d+$/.test(objectMeta(first.drawing_path)), 'stored as image/png', objectMeta(first.drawing_path))
  check(
    first.stickers.length === 3 && first.stickers.every((s) => s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1) && first.stickers.some((s) => s.x === 1 && s.y === 0),
    'three stickers stored as fractions, the one dragged off the card at its corner',
    JSON.stringify(first.stickers),
  )
  const firstPicture = await publicPicture(first.drawing_path)
  check(firstPicture.status === 200 && firstPicture.width === 480 && firstPicture.height === 640 && firstPicture.opaque, 'the public picture is 480x640 and opaque', JSON.stringify(firstPicture))
  const viewShows = await page.locator(`img[src*="${first.drawing_path}"]`).count()
  console.log(`note the card view ${viewShows ? 'shows' : 'does not show'} the drawing (CardViewPage passes drawingPath: ${Boolean(viewShows)})`)

  await openEditor()
  const savedBase = page.locator(`.edcanvas > img[src*="${first.drawing_path}"]`)
  check((await savedBase.count()) === 1 && (await savedBase.evaluate((img) => img.complete && img.naturalWidth)) === 480, 'after a reload the editor shows the saved drawing')
  check((await stickers.count()) === 3, 'and its three stickers')

  await page.getByRole('button', { name: '직접 그리기' }).click()
  check((await page.getByRole('button', { name: '지금 그림' }).getAttribute('aria-pressed')) === 'true', 'drawing continues on the saved picture')
  await page.mouse.move(box.x + 40, box.y + 60)
  await page.mouse.down()
  await page.mouse.move(box.x + 180, box.y + 60, { steps: 8 })
  await page.mouse.up()
  await save()
  const second = cardRow()
  check(second.drawing_path && second.drawing_path !== first.drawing_path, 'the edit stored a new path', second.drawing_path)
  check(JSON.stringify(objects().filter((o) => !before.includes(o))) === JSON.stringify([second.drawing_path]), 'the old object is gone and the new one is there', `${objects()}`)
  check((await publicPicture(first.drawing_path)).status >= 400, 'the old public URL no longer serves')
  const secondPicture = await publicPicture(second.drawing_path)
  check(secondPicture.status === 200 && secondPicture.opaque && secondPicture.width === 480, 'the new picture is opaque too', JSON.stringify(secondPicture))

  await openEditor()
  await page.locator('.tpl').filter({ hasText: '크리스마스 트리' }).click()
  while ((await stickers.count()) > 0) {
    await stickers.last().focus()
    await page.keyboard.press('Delete')
  }
  await save()
  const third = cardRow()
  check(third.drawing_path === null && third.stickers.length === 0, 'back on the template the row has no drawing and no stickers', JSON.stringify(third))
  check(JSON.stringify(objects()) === JSON.stringify(before), 'and the bucket has no object of this run', `${objects()}`)
  check(JSON.stringify(third) === JSON.stringify(original), 'the card is as it was before the run')
  const hidesMyCard = (url) => url.pathname.endsWith('/rest/v1/tree_cards') && url.searchParams.get('select') === 'id' && url.searchParams.has('user_id')
  await page.route(hidesMyCard, (route) =>
    route.request().headers().accept?.includes('vnd.pgrst.object')
      ? route.fulfill({ status: 406, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', details: '0 rows', hint: null, message: 'no rows' }) })
      : route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  const storageCalls = []
  page.on('response', (r) => r.url().includes('/storage/v1/object/card-images') && storageCalls.push(`${r.request().method()} ${r.status()}`))
  const newUrl = `/groups/${original.group_id}/members/${original.house_id}/cards/new`
  await page.goto(`${APP}${newUrl}`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '트리에 걸기' }).waitFor()
  check(new URL(page.url()).pathname === newUrl && (await page.getByRole('button', { name: '카드 삭제' }).count()) === 0, 'the new-card screen opens with 트리에 걸기 and no 카드 삭제')
  await page.evaluate(() => document.fonts.ready)
  const shots = resolve(frontend, '..', '..', 'shots', 'app')
  mkdirSync(shots, { recursive: true })
  await page.locator('#shell').screenshot({ path: join(shots, 'card-editor__new.png') })
  await page.getByRole('button', { name: '트리에 걸기' }).click()
  check((await page.getByRole('alert').innerText()) === '편지를 써 주세요' && (await page.getByLabel('편지').isVisible()), 'an empty letter is refused and the back opens')
  await page.getByLabel('편지').fill('두 번째 카드는 걸리지 않아요')
  await page.getByRole('button', { name: '앞면' }).click()
  await page.getByRole('button', { name: '직접 그리기' }).click()
  await page.mouse.move(box.x + 50, box.y + 150)
  await page.mouse.down()
  await page.mouse.move(box.x + 190, box.y + 180, { steps: 8 })
  await page.mouse.up()
  await page.getByRole('button', { name: '트리에 걸기' }).click()
  await page.getByRole('button', { name: '내 카드 보기' }).waitFor()
  check((await page.getByRole('alert').innerText()).startsWith('이미 카드를 걸었어요'), 'a second card is refused as a duplicate', (await page.getByRole('alert').innerText()).replace('\n', ' / '))
  check((await page.locator('.paper .lines').innerText()) === '두 번째 카드는 걸리지 않아요' && (await page.getByRole('button', { name: '편지 복사' }).isVisible()), 'the letter stays, with 편지 복사')
  check(storageCalls.join() === 'POST 200,DELETE 200', 'its drawing was uploaded, then removed', storageCalls.join())
  check(JSON.stringify(objects()) === JSON.stringify(before) && JSON.stringify(cardRow()) === JSON.stringify(original), 'the bucket and the card are untouched')
  check(errors.length === 1 && errors[0].startsWith('card save failed {code: 23505'), 'the only console error of the run is that refusal', errors.join(' | '))
  await page.unroute(hidesMyCard)
  await page.getByRole('button', { name: '내 카드 보기' }).click()
  await page.waitForURL(`${APP}/cards/${original.id}`)
  check(true, '내 카드 보기 goes to my card')
} finally {
  await browser.close()
  const now = cardRow()
  if (JSON.stringify(now) !== JSON.stringify(original)) {
    const lit = (v) => (v === null ? 'null' : `'${String(v).replaceAll("'", "''")}'`)
    sql(`update tree_cards set template = ${lit(original.template)}, letter = ${lit(original.letter)}, stickers = ${lit(JSON.stringify(original.stickers))}::jsonb, drawing_path = ${lit(original.drawing_path)} where id = '${original.id}'`)
    console.log('restored the card row')
  }
  const left = objects().filter((o) => !before.includes(o))
  if (left.length) {
    const { error } = await client.storage.from('card-images').remove(left)
    console.log(error ? `could not remove ${left}: ${error.message}` : `removed leftover objects ${left}`)
  }
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed')
process.exit(failed ? 1 : 0)
