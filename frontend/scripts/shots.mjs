// Screenshots of the design prototype (시안 D) and of the real app, side by side, for the porting work.
//
//   node scripts/shots.mjs [--desktop] [screen[/state] ...]     no screen: all of them
//
// Writes <test_result>/shots/design/<screen>.png (the prototype's phone shell) and <test_result>/shots/app/<screen>.png
// (the same route in the app on local Supabase, signed in as a seed user). A /state picks a prototype state
// (home/empty) and only changes the design shot. --desktop shoots a 1440x900 viewport into <screen>@desktop.png.
// Exits 1 and lists the screens where a page threw or the console logged an error.
import { execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

// The seed user already has a card and new@local.test has no profile, so neither reaches the new-card screen.
// The editor's own lookup of my card is answered with "none" instead (as verify-card-editor.mjs does).
const HIDDEN_CARD = 'no rows (shots.mjs hideMyCard)'
const hideMyCard = (page) =>
  page.route(
    (url) => url.pathname.endsWith('/rest/v1/tree_cards') && url.searchParams.get('select') === 'id' && url.searchParams.has('user_id'),
    (route) =>
      route.request().headers().accept?.includes('vnd.pgrst.object')
        ? route.fulfill({ status: 406, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', details: '0 rows', hint: null, message: HIDDEN_CARD }) })
        : route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )

// proto: the prototype's #hash when it is not the screen name; null when the prototype has no such screen.
// as: which seed user opens the route (default user); null is signed out.
// prepare: runs on the page before it opens the route.
const SCREENS = [
  { screen: 'home', route: () => '/' },
  { screen: 'cards', route: () => '/cards' },
  { screen: 'card-view', route: (id) => `/cards/${id.card}` },
  { screen: 'card-editor', route: () => '/cards/new', prepare: hideMyCard },
  { screen: 'card-edit', proto: 'card-editor/edit', route: (id) => `/cards/${id.myCard}/edit` },
  { screen: 'login', route: () => '/login', as: null },
  { screen: 'auth-callback', route: () => '/auth/callback' },
  { screen: 'profile-setup', route: () => '/profile/setup', as: 'new' },
  { screen: 'group-create', route: () => '/groups/new' },
  { screen: 'invite', route: (id) => `/g/${id.code}`, as: 'new' },
  { screen: 'group-home', route: (id) => `/groups/${id.group}` },
  { screen: 'house', route: (id) => `/groups/${id.group}/members/${id.member}` },
  { screen: 'gift-editor', route: (id) => `/groups/${id.group}/gifts/new?to=${id.member}` },
  // Opened from the group home, with no house named: the 받는 사람 step lists the members.
  { screen: 'gift-editor-pick', proto: 'gift-editor', route: (id) => `/groups/${id.group}/gifts/new` },
  { screen: 'gift-edit', proto: 'gift-editor/edit', route: (id) => `/groups/${id.group}/gifts/${id.box}/edit`, as: 'admin' },
  { screen: 'open', route: (id) => `/groups/${id.group}/open` },
  { screen: 'me', route: () => '/me' },
  { screen: 'credits', route: () => '/credits' },
  { screen: 'admin', route: () => '/admin', as: 'admin' },
  { screen: 'not-found', route: () => '/no-such-page' },
]

// Failed requests the app makes on purpose. The notify columns are not in this backend yet and the app asks for them
// to find that out (fetchNotifySettings in features/notify/notify.ts). Delete the entry when the migration lands.
// The second is the "no card" answer hideMyCard gives the card editor.
const EXPECTED = [/column user_settings\.notify_channel does not exist/, /shots\.mjs hideMyCard/]

const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1440, height: 900 }
const PORT = 5183
const APP = `http://localhost:${PORT}`
const PASSWORD = 'password123'

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolve(frontend, '..', '..')
const designDir = join(root, 'design-d')
const shotsDir = join(root, 'shots')

const args = process.argv.slice(2)
const desktop = args.includes('--desktop')
const asked = args.filter((a) => !a.startsWith('--'))
const wanted = (asked.length ? asked : SCREENS.map((s) => s.screen)).map((arg) => {
  const [name, state] = arg.split('/')
  const entry = SCREENS.find((s) => s.screen === name)
  if (!entry) {
    console.error(`unknown screen "${name}". Known: ${SCREENS.map((s) => s.screen).join(', ')}`)
    process.exit(2)
  }
  return { entry, state }
})
const viewport = desktop ? DESKTOP : PHONE
const fileName = (name) => `${name.replace('/', '__')}${desktop ? '@desktop' : ''}.png`

// Playwright is installed globally on this machine, not in the project.
async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
    return createRequire(join(globalRoot, 'x.js'))('playwright')
  }
}

// The prototype folder may ship without its index.html. This page is that file: the same markup its app.js looks up
// by id, loading the prototype's own stylesheet and scripts.
function prototypePage() {
  const own = join(designDir, 'index.html')
  if (existsSync(own)) return pathToFileURL(own).href
  const url = (file) => pathToFileURL(join(designDir, file)).href
  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Christmas Gift For You · 눈 내리는 저녁</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gaegu:wght@700&family=Nanum+Pen+Script&family=Noto+Sans+KR:wght@400;500;700&display=swap">
<link rel="stylesheet" href="${url('styles.css')}">
</head>
<body>
<div id="scene" aria-hidden="true">
  <div class="moon"></div>
  <canvas class="snow" id="pageSnow"></canvas>
  <svg class="forest" id="pageForest" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice"></svg>
</div>
<div class="frame">
  <nav class="rail" id="rail" aria-label="화면 목록"></nav>
  <div class="stage">
    <div class="shell" id="shell">
      <header class="appbar" id="appbar"></header>
      <main class="view" id="view" tabindex="-1"></main>
      <nav class="tabbar" id="tabbar" aria-label="하단 탭"></nav>
      <div class="toast" id="toast" role="status" aria-live="polite"></div>
    </div>
  </div>
  <aside class="info" id="info" aria-label="화면 정보"></aside>
</div>
${['mock-data.js', 'art.js', 'app.js', 'screens-a.js', 'screens-b.js'].map((f) => `<script src="${url(f)}"></script>`).join('\n')}
</body>
</html>
`
  const file = join(shotsDir, '_prototype.html')
  writeFileSync(file, html)
  return pathToFileURL(file).href
}

// Only the phone shell: no screen rail, no info panel, no 화면 목록 button.
const PROTOTYPE_ONLY_SHELL = `.rail, .info, .menubtn { display: none !important; } .frame { grid-template-columns: 1fr !important; }`

async function settle(page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
}

// Collects what went wrong on a page; a screen with any entry fails the run.
function watch(page) {
  const errors = []
  page.on('pageerror', (e) => errors.push(`threw: ${e.message}`))
  // A failed request is named by its response below; the console's own line for it carries no address.
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(`console: ${m.text()}`))
  page.on('response', async (r) => {
    if (r.status() < 400) return
    const body = await r.text().catch(() => '')
    if (!EXPECTED.some((known) => known.test(body))) errors.push(`${r.status()} ${r.request().method()} ${r.url()} ${body.slice(0, 200)}`)
  })
  return errors
}

async function shoot(page, file, errors) {
  const shell = page.locator('#shell')
  if (!(await shell.count())) errors.push('no #shell on the page')
  if (desktop || !(await shell.count())) await page.screenshot({ path: file })
  else await shell.screenshot({ path: file })
}

async function devServer() {
  const up = () => fetch(APP).then((r) => r.ok, () => false)
  if (await up()) return
  // Left running, so screens shot in parallel by several people share one server.
  const child = spawn(process.execPath, [join(frontend, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
    cwd: frontend,
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  for (let i = 0; i < 120; i++) {
    if (await up()) return console.log(`started vite on ${APP} (pid ${child.pid}, left running)`)
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`vite did not come up on ${APP}`)
}

// Signs in the way the app does and returns the client plus exactly what supabase-js wrote to its storage.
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
  const { data, error } = await client.auth.signInWithPassword({ email: `${who}@local.test`, password: PASSWORD })
  if (error) throw new Error(`sign-in as ${who}@local.test failed: ${error.message}. Is local Supabase up and seeded?`)
  return { client, stored, userId: data.user.id }
}

const one = async (query, what) => {
  const { data, error } = await query.limit(1)
  if (error) throw new Error(`${what}: ${error.message}`)
  if (!data.length) throw new Error(`${what}: the seed has no such row`)
  return data[0]
}

// The ids the routes need, read from the seed as the users who can see them.
async function seedIds(user, admin) {
  const { group_id: group } = await one(user.client.from('group_members').select('group_id').eq('user_id', user.userId).order('group_id'), 'my group')
  return {
    card: (await one(user.client.from('tree_cards').select('id').neq('user_id', user.userId), "someone else's card")).id,
    myCard: (await one(user.client.from('tree_cards').select('id').eq('user_id', user.userId), 'my card')).id,
    group,
    code: (await one(user.client.from('groups').select('invite_code').eq('id', group), 'invite code')).invite_code,
    // Ordered so it is always the same house: 산타's, where demo-seed/group.sql puts the drawn, stickered box.
    member: (await one(user.client.from('group_members').select('user_id').eq('group_id', group).neq('user_id', user.userId).order('user_id'), 'another member')).user_id,
    box: (await one(admin.client.from('gift_box_contents').select('box_id').eq('sender_id', admin.userId), 'a gift box the admin sent')).box_id,
  }
}

const failures = []
const { chromium } = await loadPlaywright()
const browser = await chromium.launch()
mkdirSync(join(shotsDir, 'design'), { recursive: true })
mkdirSync(join(shotsDir, 'app'), { recursive: true })

try {
  if (existsSync(designDir)) {
    const proto = prototypePage()
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' })
    for (const { entry, state } of wanted) {
      const hash = entry.proto === undefined ? entry.screen : entry.proto
      if (hash === null) continue
      const target = state ? `${hash.split('/')[0]}/${state}` : hash
      const page = await context.newPage()
      const errors = watch(page)
      await page.goto(`${proto}#${target}`, { waitUntil: 'load' })
      await page.addStyleTag({ content: PROTOTYPE_ONLY_SHELL })
      await settle(page)
      const renderError = await page.evaluate(() => document.body.dataset.err)
      if (renderError) errors.push(`render: ${renderError}`)
      await shoot(page, join(shotsDir, 'design', fileName(state ? `${entry.screen}/${state}` : entry.screen)), errors)
      if (errors.length) failures.push(`design ${target}: ${errors.join(' | ')}`)
      await page.close()
    }
    await context.close()
  } else {
    console.log(`no prototype at ${designDir}; design shots skipped`)
  }

  process.loadEnvFile(join(frontend, '.env.local'))
  await devServer()
  const users = { user: await signIn('user'), admin: await signIn('admin'), new: await signIn('new') }
  const ids = await seedIds(users.user, users.admin)
  const contexts = {}
  for (const entry of new Set(wanted.map((w) => w.entry))) {
    const who = entry.as === undefined ? 'user' : entry.as
    const key = String(who)
    if (!contexts[key]) {
      contexts[key] = await browser.newContext({ viewport, reducedMotion: 'reduce' })
      if (who)
        await contexts[key].addInitScript((stored) => {
          for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v)
        }, users[who].stored)
    }
    const page = await contexts[key].newPage()
    const errors = watch(page)
    const route = entry.route(ids)
    await entry.prepare?.(page)
    await page.goto(APP + route, { waitUntil: 'networkidle' })
    await settle(page)
    // A guard or the screen itself may send the visit elsewhere; the shot is then of that other screen.
    const { pathname, search } = new URL(page.url())
    const landed = pathname + search
    if (landed !== route) console.log(`note: ${entry.screen} asked for ${route} and landed on ${landed}`)
    await shoot(page, join(shotsDir, 'app', fileName(entry.screen)), errors)
    if (errors.length) failures.push(`app ${entry.screen} (${route}): ${errors.join(' | ')}`)
    await page.close()
  }
} finally {
  await browser.close()
}

console.log(`shots in ${shotsDir}`)
if (failures.length) {
  console.error(`\n${failures.length} screen(s) failed:\n${failures.map((f) => `  ${f}`).join('\n')}`)
  process.exit(1)
}
