/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { buildIcs, ICS_FILE_NAME, ICS_OPEN_AT } from './src/features/notify/calendar.ts'

// Served as a real file (text/calendar) so in-app browsers open it; see ICS_OPEN_AT. A build without a site
// address fails rather than ship a calendar event that links to localhost.
function icsFile(site: string): Plugin {
  return {
    name: 'ics-file',
    configureServer(server) {
      server.middlewares.use(`/${ICS_FILE_NAME}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
        res.end(buildIcs(site || 'http://localhost:5173', ICS_OPEN_AT, new Date()))
      })
    },
    generateBundle() {
      if (!site) this.error('VITE_SITE_URL is empty: set the site address for the .ics (see .env.example)')
      this.emitFile({ type: 'asset', fileName: ICS_FILE_NAME, source: buildIcs(site, ICS_OPEN_AT, new Date()) })
    },
  }
}

// Every character the app's own source uses, for preloadHandFonts (design/fonts.ts). Read once when Vite starts.
function appGlyphs(dir: string): string {
  const glyphs = new Set<string>()
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || entry.name.includes('.test.')) continue
    for (const c of readFileSync(join(entry.parentPath, entry.name), 'utf8')) if (c >= ' ') glyphs.add(c)
  }
  return [...glyphs].sort().join('')
}

export default defineConfig(({ mode }) => {
  // '' loads every variable, so VERCEL_PROJECT_PRODUCTION_URL from the Vercel build counts too.
  const env = loadEnv(mode, process.cwd(), '')
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL
  return {
    define: { __APP_GLYPHS__: JSON.stringify(appGlyphs('src')) },
    plugins: [react(), tailwindcss(), icsFile(env.VITE_SITE_URL || (vercel ? `https://${vercel}` : ''))],
    test: {
      // createClient throws on a missing URL, and time.ts imports the client at load.
      env: { VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_ANON_KEY: 'test' },
    },
  }
})
