// Drives the gift screens in a real browser against the worktree's local Supabase and checks what they stored.
//
//   node scripts/verify-gift.mjs
//
// 루돌프 (user@local.test) places a gift for 산타 with a box drawing and stickers, then edits it; 산타
// (admin@local.test) opens it after the open time and reports it twice. app_config.open_at is moved into the past
// for that last part and put back at the end. Rerunnable: it starts and ends by removing its own gift.
// He then cancels it, sends one more to see the box drop under the tree, is refused a duplicate (the read-only page
// with 편지 복사), picks 도윤 from the member list of an editor opened with no house named, and makes an all-manito group with a drawn entry box, which the script deletes again.
// Screenshots of the states shots.mjs cannot reach go to <test_result>/shots/app/gift-*.png and open-*.png.
// Exits 1 on a failed check, a page error, a console error or an unexpected HTTP 400+.
import { execFileSync, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const DB = 'supabase_db_econo-design-d'
const APP = 'http://localhost:5183'
const GROUP = '21000000-0000-0000-0000-000000000001'
const MANITO_BOX = '64000000-0000-0000-0000-000000000001'
// A demo member of the group (demo-seed/group.sql) 루돌프 has sent nothing to.
const DOYUN = '60000000-0000-0000-0000-000000000005'
// A demo group 루돌프 is in and has received nothing in (demo-seed/group.sql).
const EMPTY_GROUP = '62000000-0000-0000-0000-000000000001'
const ENTRY_GROUP = '검증용 입장 그룹'
// The open time the migrations set; used only when a crashed run left a moved one behind.
const DEFAULT_OPEN_AT = '2026-12-25 03:25:00+00'
// Requests the app makes knowing they may fail, and its own log lines for them: the notify columns this backend
// lacks, the second report, and the duplicate gift this script sets up.
const EXPECTED = [/column user_settings\.notify_channel does not exist/, /reports_reporter_id_target_type_target_id_key/, /already_sent/]
// The YouTube player's own requests and console lines are not ours to fix.
const THIRD_PARTY = /youtube|ytimg|google|doubleclick|ggpht/i

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const shots = join(frontend, '..', '..', 'shots', 'app')

const sql = (query) => execFileSync('docker', ['exec', DB, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim()

let failed = 0
function check(ok, what, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  [${detail}]` : ''}`)
  if (!ok) failed += 1
}

// Playwright is installed globally on this machine, not in the project (same as shots.mjs).
async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    return createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x.js'))('playwright')
  }
}

async function signIn(who) {
  const stored = {}
  const storage = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => void (stored[k] = v), removeItem: (k) => void delete stored[k] }
  const client = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { storage, autoRefreshToken: false } })
  const { data, error } = await client.auth.signInWithPassword({ email: `${who}@local.test`, password: 'password123' })
  if (error) throw new Error(`sign-in as ${who}@local.test failed: ${error.message}`)
  return { client, stored, id: data.user.id }
}

const errors = []
async function pageFor(browser, user, label, reducedMotion = 'reduce') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion })
  await context.addInitScript((stored) => {
    for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v)
  }, user.stored)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`${label} threw: ${e.message}`))
  page.on('console', (m) => {
    const where = m.location().url
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource') && !THIRD_PARTY.test(where) && !THIRD_PARTY.test(m.text()) && !EXPECTED.some((known) => known.test(m.text())))
      errors.push(`${label} console: ${m.text()}`)
  })
  page.on('response', async (r) => {
    if (r.status() < 400 || THIRD_PARTY.test(r.url())) return
    const body = await r.text().catch(() => '')
    if (!EXPECTED.some((known) => known.test(body))) errors.push(`${label} ${r.status()} ${r.request().method()} ${r.url()} ${body.slice(0, 160)}`)
  })
  return page
}

const shoot = async (page, name, settle = 300) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(settle)
  await page.locator('#shell').screenshot({ path: join(shots, `${name}.png`) })
}

const myGift = (sender, recipient) =>
  sql(`select b.id from gift_boxes b join gift_box_contents c on c.box_id = b.id
        where b.group_id = '${GROUP}' and c.sender_id = '${sender}' and b.recipient_id = '${recipient}' and b.kind = 'designated'`)
const face = (boxId) => sql(`select faces ->> 'front' from gift_boxes where id = '${boxId}'`)
const stored = (path) => sql(`select count(*) from storage.objects where bucket_id = 'gift-faces' and name = '${path}'`) === '1'
const reports = (boxId, reporter) => sql(`select count(*) from reports where target_type = 'gift' and target_id = '${boxId}' and reporter_id = '${reporter}'`)

// Leaves the stack as the demo seeds wrote it: no gift from 루돌프 to 산타, no drawing files of his, nothing opened.
async function cleanUp(user, admin) {
  for (const boxId of [myGift(user.id, admin.id), myGift(user.id, DOYUN)].filter(Boolean)) {
    sql(`delete from reports where target_type = 'gift' and target_id = '${boxId}'`)
    sql(`delete from gift_boxes where id = '${boxId}'`)
  }
  const { data: files } = await user.client.storage.from('gift-faces').list(user.id)
  if (files?.length) await user.client.storage.from('gift-faces').remove(files.map((f) => `${user.id}/${f.name}`))
  const { data: photos } = await user.client.storage.from('gift-photos').list(user.id)
  if (photos?.length) await user.client.storage.from('gift-photos').remove(photos.map((f) => `${user.id}/${f.name}`))
  sql(`delete from groups where name = '${ENTRY_GROUP}' and created_by = '${user.id}'`)
  sql(`update gift_boxes set opened_at = null where id = '${MANITO_BOX}'`)
  sql(`delete from gift_replies where box_id = '${MANITO_BOX}'`)
  // Saves and uploads share a per-minute limit; a rerun must not trip over the run before it.
  sql(`delete from write_events where user_id in ('${user.id}', '${admin.id}')`)
}

// A drag across the box front, in fractions of the stage.
async function drawLine(page, from, to) {
  const box = await page.locator('.gstage.on').boundingBox()
  const at = ([x, y]) => [box.x + box.width * x, box.y + box.height * y]
  await page.mouse.move(...at(from))
  await page.mouse.down()
  await page.mouse.move(...at(to), { steps: 12 })
  await page.mouse.up()
}

// Whether a stored drawing has paint around a point of the box (fractions of the art), read in the browser.
const paintedAt = (page, path, x, y) =>
  page.evaluate(
    async ([url, fx, fy]) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 320
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, 320, 320)
      return ctx.getImageData(fx * 320 - 8, fy * 320 - 8, 16, 16).data.some((v, i) => i % 4 === 3 && v > 0)
    },
    [`${process.env.VITE_SUPABASE_URL}/storage/v1/object/public/gift-faces/${path}`, x, y],
  )

// From 받는 사람 (or 상자) to 확인 with only a letter inside.
async function quickToCheck(page, letter) {
  while (!(await page.getByRole('button', { name: '다음 · 확인' }).count())) await page.getByRole('button', { name: /^다음/ }).click()
  await page.getByRole('textbox', { name: '편지' }).fill(letter)
  await page.getByRole('button', { name: '다음 · 확인' }).click()
}

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

process.loadEnvFile(join(frontend, '.env.local'))
mkdirSync(shots, { recursive: true })
const user = await signIn('user')
const admin = await signIn('admin')
const openAtNow = sql('select open_at from app_config')
const openAt = sql('select open_at > now() from app_config') === 't' ? openAtNow : DEFAULT_OPEN_AT
const { chromium } = await loadPlaywright()
const browser = await chromium.launch()

try {
  sql(`update app_config set open_at = '${openAt}'`)
  await cleanUp(user, admin)

  const picker = await pageFor(browser, user, 'picker')
  await picker.goto(`${APP}/groups/${GROUP}/gifts/new`, { waitUntil: 'networkidle' })
  check(await picker.getByRole('radio', { name: /마니또로 보내기/ }).isChecked(), 'with no house named the editor opens on the manito gift')
  await picker.getByRole('radio', { name: '친구를 골라서 보내기' }).check()
  const friends = picker.getByRole('group', { name: '받는 사람 고르기' }).getByRole('button')
  const names = await friends.evaluateAll((buttons) => buttons.map((b) => b.querySelector('.truncate').textContent))
  check(names.join() === '산타,민지,하늘,유진,서준,도윤', 'the list is every member but me', names.join())
  check(await picker.getByRole('button', { name: '다음 · 상자' }).isDisabled(), '다음 waits until a friend is picked')
  await friends.filter({ hasText: '도윤' }).click()
  check(await picker.getByRole('radio', { name: '도윤님에게' }).isChecked(), 'the picked friend is named on the radio')
  await shoot(picker, 'gift-editor__pick')
  await quickToCheck(picker, '도윤아, 메리 크리스마스!')
  check(await picker.getByText('도윤님에게', { exact: true }).isVisible(), '확인 names the picked friend')
  await picker.getByRole('button', { name: '보내기' }).click()
  await picker.waitForURL(`**/groups/${GROUP}/members/${DOYUN}`)
  check(myGift(user.id, DOYUN) !== '', 'the gift is stored for the picked friend and the editor returns to his house')
  await picker.goto(`${APP}/groups/${GROUP}/gifts/new`, { waitUntil: 'networkidle' })
  await picker.getByRole('radio', { name: '친구를 골라서 보내기' }).check()
  check(await friends.filter({ hasText: '도윤' }).isDisabled(), 'a friend who already has my gift cannot be picked again')
  check(await picker.getByText('한 친구에게는 선물을 하나만 놓을 수 있어요').isVisible(), 'and the screen says why')
  await picker.context().close()
  sql(`delete from gift_boxes where id = '${myGift(user.id, DOYUN)}'`)
  sql(`delete from write_events where user_id = '${user.id}'`)

  const page = await pageFor(browser, user, 'sender')
  await page.goto(`${APP}/groups/${GROUP}/gifts/new?to=${admin.id}`, { waitUntil: 'networkidle' })
  check(await page.getByRole('radio', { name: '산타님에게' }).isChecked(), 'new gift opens on 받는 사람 with 산타 picked')
  check(await page.locator('.gesteps button').nth(2).isDisabled(), 'a step not reached yet cannot be opened')
  await shoot(page, 'gift-editor__to')

  await page.getByRole('button', { name: '다음 · 상자' }).click()
  await page.getByRole('button', { name: '겨울밤', exact: true }).click()
  await shoot(page, 'gift-editor__box')

  await page.getByRole('button', { name: '다음 · 그림·스티커' }).click()
  await drawLine(page, [0.25, 0.58], [0.75, 0.82])
  await page.getByRole('button', { name: '금색' }).click()
  await drawLine(page, [0.75, 0.58], [0.25, 0.82])
  check(await page.getByRole('button', { name: '되돌리기' }).isEnabled(), 'a drawn line can be undone')
  await shoot(page, 'gift-editor__draw')
  await page.getByRole('button', { name: /^스티커 0\/20/ }).click()
  await page.getByRole('button', { name: '별 스티커 붙이기' }).click()
  await page.getByRole('button', { name: '종 스티커 붙이기' }).click()
  check(await page.locator('.gstage .gsk').count() === 2, 'two stickers sit on the box')
  await shoot(page, 'gift-editor__sticker')

  await page.getByRole('button', { name: '다음 · 속 채우기' }).click()
  await page.getByRole('textbox', { name: '편지' }).fill('산타야, 올해도 선물 나르느라 고생 많았어. 메리 크리스마스!')
  await page.getByRole('button', { name: /편지 넣기/ }).click()
  await page.getByRole('tab', { name: /사진/ }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG_1PX })
  await page.getByRole('tab', { name: '사진 1' }).waitFor()
  await page.getByText('올리는 중').waitFor({ state: 'detached' })
  await shoot(page, 'gift-editor__inside')

  await page.getByRole('button', { name: '다음 · 확인' }).click()
  check(await page.getByText('그림 있음 · 스티커 2개').isVisible(), '확인 lists the drawing and both stickers')
  await shoot(page, 'gift-editor__check')
  await page.getByRole('button', { name: '보내기' }).click()
  await page.waitForURL(`**/groups/${GROUP}/members/${admin.id}`)

  const boxId = myGift(user.id, admin.id)
  check(!!boxId, 'place_gift stored the row', boxId)
  const row = sql(`select box_color, ribbon_color, jsonb_array_length(stickers) from gift_boxes where id = '${boxId}'`)
  check(row === 'navy|white|2', 'the row has the picked colors and two stickers', row)
  const firstFace = face(boxId)
  check(new RegExp(`^${user.id}/[0-9a-f-]{36}\\.png$`).test(firstFace), 'faces.front is {my id}/{uuid}.png', firstFace)
  check(stored(firstFace), 'the drawing is an object in bucket gift-faces')
  const png = await fetch(`${process.env.VITE_SUPABASE_URL}/storage/v1/object/public/gift-faces/${firstFace}`)
  check(png.ok && png.headers.get('content-type') === 'image/png', 'the object is served as image/png', `${png.status} ${png.headers.get('content-type')}`)

  await page.goto(`${APP}/groups/${GROUP}/gifts/${boxId}/edit`, { waitUntil: 'networkidle' })
  check((await page.locator('.gstage image').first().getAttribute('href'))?.endsWith(firstFace), 'the editor draws faces.front on the box')
  await shoot(page, 'gift-edit__drawn')
  await page.locator('.gesteps button').nth(1).click()
  await drawLine(page, [0.5, 0.55], [0.5, 0.85])
  await page.locator('.gesteps button').nth(3).click()
  await page.getByRole('button', { name: '수정하기' }).click()
  await page.waitForURL(`**/groups/${GROUP}/members/${admin.id}`)
  const secondFace = face(boxId)
  check(secondFace && secondFace !== firstFace, 'the edit stored a new faces.front', secondFace)
  check(stored(secondFace), 'the new drawing is in gift-faces')
  check(!stored(firstFace), 'the old drawing is gone from gift-faces')
  const kept = sql(`select box_color, jsonb_array_length(stickers) from gift_boxes where id = '${boxId}'`)
  check(kept === 'navy|2', 'the edit kept the colors and stickers', kept)
  check(await paintedAt(page, secondFace, 0.35, 0.628), 'the new drawing still holds the first lines under the added one')
  check(!(await paintedAt(page, secondFace, 0.3, 0.48)), 'and is blank where nothing was drawn')

  sql(`update app_config set open_at = now() - interval '1 minute'`)

  const mine = await pageFor(browser, user, 'recipient 루돌프')
  await mine.goto(`${APP}/groups/${GROUP}/open`, { waitUntil: 'networkidle' })
  check(await mine.locator('.giftbtn').count() === 3, '루돌프 sees three received boxes')
  await mine.getByRole('button', { name: /^마니또 선물/ }).click()
  await mine.getByRole('button', { name: '상자 열기' }).click()
  await mine.getByRole('heading', { name: '🎁 마니또는 서준님이었어요' }).waitFor()
  check(await mine.locator('.turntable').isVisible(), 'the manito box shows its sender, letter and song')
  await shoot(mine, 'open__after')
  await mine.goto(`${APP}/groups/${EMPTY_GROUP}/open`, { waitUntil: 'networkidle' })
  check(await mine.getByText('이번엔 도착한 선물이 없어요.').isVisible(), 'a group with nothing received shows the empty state')
  check(await mine.getByRole('link', { name: '공개 트리 보러 가기' }).isVisible(), 'the empty state points to the public tree')
  await shoot(mine, 'open__empty')
  await mine.context().close()

  const theirs = await pageFor(browser, admin, 'recipient 산타')
  const order = sql(`select string_agg(id::text, ',' order by id) from gift_boxes where group_id = '${GROUP}' and recipient_id = '${admin.id}'`).split(',')
  const openMine = async () => {
    await theirs.goto(`${APP}/groups/${GROUP}/open`, { waitUntil: 'networkidle' })
    await theirs.locator('.giftbtn').nth(order.indexOf(boxId)).click()
  }
  await openMine()
  check((await theirs.locator('.giftbtn[aria-pressed=true] image').first().getAttribute('href'))?.endsWith(secondFace), 'the open screen draws faces.front on the received box')
  await theirs.getByRole('button', { name: '상자 열기' }).click()
  await theirs.getByRole('heading', { name: '루돌프님의 선물' }).waitFor()
  const photo = theirs.getByRole('button', { name: /사진 1 크게 보기/ })
  check(await photo.waitFor({ timeout: 5000 }).then(() => true, () => false), 'the opened gift shows its photo')
  await theirs.getByRole('button', { name: '이 선물 신고' }).click()
  await theirs.getByRole('group', { name: '신고 사유' }).scrollIntoViewIfNeeded()
  await shoot(theirs, 'open__report-reasons')
  await theirs.getByRole('button', { name: '광고·홍보' }).click()
  await theirs.getByRole('status').filter({ hasText: '신고했어요' }).first().waitFor()
  const reportRow = sql(`select target_type, reason from reports where target_id = '${boxId}' and reporter_id = '${admin.id}'`)
  check(reportRow === 'gift|spam', 'the report is a reports row with target type gift', reportRow)

  await openMine()
  await theirs.getByRole('heading', { name: '루돌프님의 선물' }).waitFor()
  await theirs.getByRole('button', { name: '이 선물 신고' }).click()
  await theirs.getByRole('button', { name: '욕설·비하' }).click()
  await theirs.locator('p[role=status]', { hasText: '이미 신고했어요' }).waitFor()
  check(await theirs.getByRole('button', { name: '이 선물 신고' }).count() === 0, 'a second report shows 이미 신고했어요 in place of the button')
  check(reports(boxId, admin.id) === '1', 'the second report added no row')
  await shoot(theirs, 'open__already-reported')
  await theirs.context().close()
  sql(`update app_config set open_at = '${openAt}'`)
  sql(`delete from write_events where user_id = '${user.id}'`)

  await page.goto(`${APP}/groups/${GROUP}/gifts/${boxId}/edit`, { waitUntil: 'networkidle' })
  await page.locator('.gesteps button').nth(3).click()
  await page.getByRole('button', { name: '선물 취소' }).click()
  await shoot(page, 'gift-edit__cancel')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForURL(`**/groups/${GROUP}/members/${admin.id}`)
  check(myGift(user.id, admin.id) === '', '선물 취소 deleted the gift row')
  check(!stored(secondFace), '선물 취소 removed its drawing from gift-faces')
  await page.context().close()

  const moving = await pageFor(browser, user, 'sender, motion on', 'no-preference')
  await moving.goto(`${APP}/groups/${GROUP}/gifts/new?to=${admin.id}`, { waitUntil: 'networkidle' })
  for (let i = 0; i < 3; i++) await moving.getByRole('button', { name: /^다음/ }).click()
  await moving.getByRole('textbox', { name: '편지' }).fill('한 번 더 보내는 선물')
  await moving.getByRole('button', { name: /편지 넣기/ }).click()
  await moving.locator('.putitem.drop').waitFor()
  await shoot(moving, 'gift-editor__put', 250)
  await moving.getByText('편지를 상자에 넣었어요').waitFor()
  await moving.getByRole('button', { name: '다음 · 확인' }).click()
  await moving.getByRole('button', { name: '보내기' }).click()
  await moving.locator('.giftdrop').waitFor()
  await shoot(moving, 'gift-editor__drop', 700)
  await moving.waitForURL(`**/groups/${GROUP}/members/${admin.id}`)
  check(myGift(user.id, admin.id) !== '', 'the box dropped under the tree and the gift was placed')
  sql(`delete from gift_boxes where id = '${myGift(user.id, admin.id)}'`)
  await moving.context().close()

  const refused = await pageFor(browser, user, 'sender, refused')
  await refused.goto(`${APP}/groups/${GROUP}/gifts/new?to=${admin.id}`, { waitUntil: 'networkidle' })
  await quickToCheck(refused, '마감 직전에 쓰던 긴 편지')
  const twin = await user.client.rpc('place_gift', {
    p_group_id: GROUP,
    p_kind: 'designated',
    p_recipient_id: admin.id,
    p_box: { box_color: 'red', ribbon_color: 'gold', stickers: [], letter: '먼저 놓인 선물', photo_paths: [], youtube_id: null },
  })
  check(!twin.error, 'a gift for the same person was placed from elsewhere meanwhile', twin.error?.message)
  await refused.getByRole('button', { name: '보내기' }).click()
  await refused.getByRole('alert').filter({ hasText: '이미 선물을 놓았어요' }).waitFor()
  check(await refused.locator('.gesteps').count() === 0, 'a save refused for good turns the editor into one read-only page')
  check(await refused.getByRole('textbox', { name: '편지' }).inputValue() === '마감 직전에 쓰던 긴 편지', 'the letter is still there')
  check(await refused.getByRole('button', { name: '편지 복사' }).isVisible(), 'with 편지 복사')
  await shoot(refused, 'gift-editor__rejected')
  await refused.context().close()
  sql(`delete from write_events where user_id = '${user.id}'`)

  const entry = await pageFor(browser, user, 'entry')
  await entry.goto(`${APP}/groups/new`, { waitUntil: 'networkidle' })
  await entry.locator('input:not([type=checkbox])').first().fill(ENTRY_GROUP)
  await entry.locator('input[type=checkbox]').first().check()
  await entry.getByRole('button', { name: '만들기', exact: true }).click()
  await entry.getByRole('button', { name: '다음 · 그림·스티커' }).click()
  await drawLine(entry, [0.3, 0.6], [0.7, 0.8])
  await shoot(entry, 'gift-editor__join')
  await quickToCheck(entry, '나의 마니또에게 보내는 편지')
  await entry.getByRole('button', { name: '이 선물로 참여하기' }).click()
  await entry.locator('.gesteps').waitFor({ state: 'detached' })
  const entryFace = sql(`select b.faces ->> 'front' from gift_boxes b join groups g on g.id = b.group_id where g.name = '${ENTRY_GROUP}' and b.kind = 'manito'`)
  check(new RegExp(`^${user.id}/[0-9a-f-]{36}\\.png$`).test(entryFace) && stored(entryFace), 'an entry box made the group and carries its drawing', entryFace)
  check((await entry.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('giftEntry:')))).length === 0, 'the entry draft is gone from the browser once it went through')
  await entry.context().close()
} finally {
  sql(`update app_config set open_at = '${openAt}'`)
  await cleanUp(user, admin).catch((e) => console.error('clean-up failed', e))
  await browser.close()
}

check(sql('select open_at from app_config') === openAtNow || openAt === DEFAULT_OPEN_AT, 'app_config.open_at is back', sql('select open_at from app_config'))
check(errors.length === 0, 'no page error, console error or unexpected HTTP 400+', errors.join(' | '))
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed')
process.exit(failed ? 1 : 0)
