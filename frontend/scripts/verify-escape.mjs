// Checks that text from the database never becomes markup, on the worktree's local Supabase only:
//
//   node scripts/verify-escape.mjs
//
// It writes HTML payloads straight into the rows the screens draw from (every nickname, group name, card template,
// card and box sticker id, box colour and box drawing path), past the app's own validation, then opens home, cards,
// card-view, group-home, house, open, me and admin. A screen fails when an element with a payload id exists, when
// the page throws, or when the nickname payload is not on it as plain text (the screen never drew the poisoned row,
// so it proved nothing). The open time is moved into the past for the run so the open screen shows senders.
// The original rows are kept in the schema xss_verify and put back at the end; a run that was killed is put back at
// the start of the next one. Exits 1 when any screen fails.
import { execFileSync, execSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const PORT = 5183
const APP = `http://localhost:${PORT}`
const DB_CONTAINER = 'supabase_db_econo-design-d'
const GROUP = '21000000-0000-0000-0000-000000000001'
const USER = '10000000-0000-0000-0000-000000000002'
const ADMIN = '10000000-0000-0000-0000-000000000001'
const ADMIN_CARD = '41000000-0000-0000-0000-000000000001'
// profiles.nickname holds 12 characters, which this fills: the quote closes an attribute the name sits in, the tag
// becomes an element wherever the name is put into markup as text. There is no room left for a single quote.
const NICK = `"><i id=xss>`
const MARK = (name) => `"><i id=xss-${name}>`

const SCREENS = [
  { screen: 'home', route: '/' },
  { screen: 'cards', route: '/cards' },
  { screen: 'card-view', route: `/cards/${ADMIN_CARD}` },
  { screen: 'group-home', route: `/groups/${GROUP}` },
  { screen: 'house', route: `/groups/${GROUP}/members/${ADMIN}` },
  { screen: 'open', route: `/groups/${GROUP}/open` },
  { screen: 'me', route: '/me' },
  { screen: 'admin', route: '/admin', as: 'admin' },
]

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Playwright is installed globally on this machine, not in the project (as in shots.mjs).
async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
    return createRequire(join(globalRoot, 'x.js'))('playwright')
  }
}

const sql = (script) =>
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], {
    input: script,
    encoding: 'utf8',
  }).trim()

const stickers = (name) => JSON.stringify([{ id: MARK(name), x: 0.5, y: 0.5 }])

// Triggers are skipped: they rate-limit card saves, lock nicknames and stamp updated_at, none of which is under test.
const POISON = `
begin;
set local session_replication_role = replica;
create schema xss_verify;
create table xss_verify.profiles as select id, nickname from public.profiles;
create table xss_verify.groups as select id, name from public.groups;
create table xss_verify.tree_cards as select id, template, stickers from public.tree_cards;
create table xss_verify.gift_boxes as select id, box_color, ribbon_color, stickers, faces, opened_at from public.gift_boxes;
create table xss_verify.app_config as select open_at from public.app_config;
update public.profiles set nickname = $x$${NICK}$x$;
update public.groups set name = $x$<i id=xss-grp>"'$x$;
update public.tree_cards set template = $x$${MARK('tpl')}$x$, stickers = $x$${stickers('cstk')}$x$::jsonb;
update public.gift_boxes set box_color = $x$${MARK('box')}$x$, ribbon_color = $x$${MARK('rib')}$x$,
  stickers = $x$${stickers('gstk')}$x$::jsonb, faces = jsonb_build_object('front', $x$${MARK('face')}$x$);
update public.gift_boxes set opened_at = now() where recipient_id = '${USER}';
update public.app_config set open_at = now() - interval '1 minute';
commit;`

const RESTORE = `
begin;
set local session_replication_role = replica;
update public.profiles p set nickname = b.nickname from xss_verify.profiles b where b.id = p.id;
update public.groups g set name = b.name from xss_verify.groups b where b.id = g.id;
update public.tree_cards c set template = b.template, stickers = b.stickers from xss_verify.tree_cards b where b.id = c.id;
update public.gift_boxes g set box_color = b.box_color, ribbon_color = b.ribbon_color, stickers = b.stickers,
  faces = b.faces, opened_at = b.opened_at from xss_verify.gift_boxes b where b.id = g.id;
update public.app_config set open_at = (select open_at from xss_verify.app_config);
drop schema xss_verify cascade;
commit;`

const leftOver = () => sql(`select count(*) from pg_namespace where nspname = 'xss_verify'`) === '1'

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

// Signs in the way the app does and returns what supabase-js wrote to its storage.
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
  return stored
}

process.loadEnvFile(join(frontend, '.env.local'))
if (!/127\.0\.0\.1:55321|localhost:55321/.test(process.env.VITE_SUPABASE_URL ?? ''))
  throw new Error(`refusing to run: VITE_SUPABASE_URL is ${process.env.VITE_SUPABASE_URL}, not the worktree stack on 55321`)

if (leftOver()) {
  console.log('an earlier run did not finish; putting its rows back first')
  sql(RESTORE)
}
await devServer()
const stored = { user: await signIn('user'), admin: await signIn('admin') }
const { chromium } = await loadPlaywright()
const browser = await chromium.launch()
const failures = []

try {
  sql(POISON)
  for (const { screen, route, as = 'user' } of SCREENS) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    await context.addInitScript((s) => {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
    }, stored[as])
    const page = await context.newPage()
    const threw = []
    page.on('pageerror', (e) => threw.push(e.message))
    await page.goto(APP + route, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    const found = await page.evaluate((nick) => {
      const labels = [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'))
      return {
        injected: [...document.querySelectorAll('[id^=xss]')].map((e) => `${e.id} in <${e.parentElement?.tagName.toLowerCase()}>`),
        drawn: (document.body.textContent ?? '').includes(nick) || labels.some((l) => l.includes(nick)),
      }
    }, NICK)
    const problems = [
      ...found.injected.map((i) => `injected element ${i}`),
      ...threw.map((t) => `threw: ${t}`),
      ...(found.drawn ? [] : ['the nickname payload is not on the screen as text, so the screen was not tested']),
    ]
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${screen} ${route}${problems.map((p) => `\n       ${p}`).join('')}`)
    if (problems.length) failures.push(screen)
    await context.close()
  }
} finally {
  await browser.close()
  if (leftOver()) sql(RESTORE)
}

const dirty = sql(`select (select count(*) from public.profiles where nickname like '%xss%') + (select count(*) from public.tree_cards where template like '%xss%') + (select count(*) from public.gift_boxes where box_color like '%xss%' or faces::text like '%xss%') + (select count(*) from public.groups where name like '%xss%')`)
if (dirty !== '0') {
  console.error(`${dirty} poisoned row(s) are still in the database`)
  process.exit(1)
}
console.log('rows restored')
if (failures.length) {
  console.error(`\n${failures.length} screen(s) failed: ${failures.join(', ')}`)
  process.exit(1)
}
console.log(`\nall ${SCREENS.length} screens escaped the payloads`)
