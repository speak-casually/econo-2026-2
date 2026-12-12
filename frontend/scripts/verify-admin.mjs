// Checks the admin screen (FE-17) against local Supabase, through the screen itself:
//
//   node scripts/verify-admin.mjs
//
// As admin@local.test it hides and unhides a reported card and resets a reported profile, and after each step
// reads the row back as user@local.test. Then it opens /admin as user@local.test and expects the 404 screen with no
// admin request made. It works on the demo rows of <test_result>/demo-seed/admin.sql only, puts them in before it
// starts and back when it ends, so it can run again and again. Exits 1 on the first check that fails.
import { execFileSync, execSync, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const PORT = 5183
const APP = `http://localhost:${PORT}`
const DB_CONTAINER = 'supabase_db_econo-design-d'
const CARD = 'ad410000-0000-0000-0000-000000000001'
const CARD_TEXT = '무료 쿠폰 받으러 오세요'
const PROFILE = 'ad000000-0000-0000-0000-000000000001'
const NICKNAME = '광고계정01'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const seedFile = resolve(frontend, '..', '..', 'demo-seed', 'admin.sql')

// Playwright is installed globally on this machine, not in the project (as in shots.mjs).
async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
    return createRequire(join(globalRoot, 'x.js'))('playwright')
  }
}

const seed = () =>
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-q', '-v', 'ON_ERROR_STOP=1'], {
    input: readFileSync(seedFile),
    stdio: ['pipe', 'ignore', 'inherit'],
  })

async function devServer() {
  const up = () => fetch(APP).then((r) => r.ok, () => false)
  if (await up()) return
  const child = spawn(process.execPath, [join(frontend, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
    cwd: frontend,
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  for (let i = 0; i < 120; i++) {
    if (await up()) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`vite did not come up on ${APP}`)
}

// Signs in the way the app does and returns the client plus what supabase-js wrote to its storage.
async function signIn(who) {
  const stored = {}
  const storage = {
    getItem: (k) => stored[k] ?? null,
    setItem: (k, v) => void (stored[k] = v),
    removeItem: (k) => void delete stored[k],
  }
  const client = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
    auth: { storage, autoRefreshToken: false },
  })
  const { error } = await client.auth.signInWithPassword({ email: `${who}@local.test`, password: 'password123' })
  if (error) throw new Error(`sign-in as ${who}@local.test failed: ${error.message}`)
  return { client, stored }
}

let passed = 0
function check(ok, what) {
  if (!ok) throw new Error(`FAILED: ${what}`)
  passed++
  console.log(`ok  ${what}`)
}

process.loadEnvFile(join(frontend, '.env.local'))
seed()
await devServer()
const admin = await signIn('admin')
const user = await signIn('user')

// What an ordinary signed-in user can read, which is what the public tree and the group screens show.
const cardsSeenByUser = async () => {
  const { data, error } = await user.client.from('tree_cards').select('id').eq('id', CARD)
  if (error) throw error
  return data.length
}
const profileSeenByUser = async () => {
  const { data, error } = await user.client.from('profiles').select('nickname, avatar_path').eq('id', PROFILE).single()
  if (error) throw error
  return data
}

const { chromium } = await loadPlaywright()
const browser = await chromium.launch()
let failure = null
try {
  const open = async (who, path) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    await context.addInitScript((stored) => {
      for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v)
    }, who.stored)
    const page = await context.newPage()
    const adminCalls = []
    page.on('request', (r) => r.url().includes('/rpc/admin_') && adminCalls.push(r.url()))
    await page.goto(APP + path, { waitUntil: 'networkidle' })
    return { page, adminCalls }
  }

  const { page } = await open(admin, '/admin')
  const cardRow = page.locator('tr', { hasText: CARD_TEXT })
  const profileRow = page.locator('tr', { hasText: `닉네임: ${NICKNAME}` })
  await cardRow.waitFor()
  check((await cardsSeenByUser()) === 1, 'before: user@local.test can read the reported card')
  check((await cardRow.getByText('공개 중').count()) === 1, 'before: the card row says 공개 중')

  await cardRow.getByRole('button', { name: '숨기기' }).click()
  await cardRow.getByRole('button', { name: '숨김 해제' }).waitFor()
  check((await cardRow.getByText('숨김', { exact: true }).count()) === 1, 'hide: the card row says 숨김')
  check((await cardsSeenByUser()) === 0, 'hide: user@local.test can no longer read the card')

  await cardRow.getByRole('button', { name: '숨김 해제' }).click()
  await cardRow.getByRole('button', { name: '숨기기' }).waitFor()
  check((await cardsSeenByUser()) === 1, 'unhide: user@local.test can read the card again')

  check((await profileSeenByUser()).nickname === NICKNAME, `before: the reported profile is called ${NICKNAME}`)
  await profileRow.getByRole('button', { name: '프로필 초기화' }).click()
  const dialog = page.getByRole('dialog')
  check((await dialog.getByText("사진을 지우고 닉네임을 '숨김 사용자'로 바꿔요").count()) === 1, 'reset: a confirmation says what will happen')
  await dialog.getByRole('button', { name: '취소' }).click()
  check((await profileSeenByUser()).nickname === NICKNAME, 'reset: 취소 changes nothing')

  await profileRow.getByRole('button', { name: '프로필 초기화' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '초기화' }).click()
  const resetRow = page.locator('tr', { hasText: '닉네임: 숨김 사용자' })
  await resetRow.getByText('초기화됨').waitFor()
  const after = await profileSeenByUser()
  check(after.nickname === '숨김 사용자' && after.avatar_path === null, 'reset: user@local.test sees 숨김 사용자 with no photo')
  check((await resetRow.getByRole('button').count()) === 0, 'reset: the row offers no second reset')

  await page.getByRole('button', { name: '현황' }).click()
  check((await page.getByRole('columnheader', { name: '추첨' }).count()) === 1, '현황: the group table shows the draw status')
  check((await page.getByRole('button', { name: /추첨/ }).count()) === 0, '현황: nothing on the screen runs a draw')
  await page.getByRole('button', { name: '지표' }).click()
  check((await page.getByText('공개 트리 카드 작성률').count()) === 1, '지표: the metrics table is shown')
  await page.context().close()

  const visitor = await open(user, '/admin')
  await visitor.page.getByText('페이지를 찾을 수 없어요').waitFor()
  check((await visitor.page.getByText('운영 현황').count()) === 0, 'user@local.test at /admin gets the 404 screen')
  check((await visitor.page.locator('.appbar .t').innerText()).trim() === '', 'the 404 screen does not carry the admin title')
  check(visitor.adminCalls.length === 0, 'and the page made no admin request')
  await visitor.page.context().close()
} catch (e) {
  failure = e
} finally {
  await browser.close()
  seed()
}

if (failure) {
  console.error(failure.message)
  process.exit(1)
}
console.log(`\n${passed} checks passed; demo rows restored from demo-seed/admin.sql`)
