/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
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

export default defineConfig(({ mode }) => {
  // '' loads every variable, so VERCEL_PROJECT_PRODUCTION_URL from the Vercel build counts too.
  const env = loadEnv(mode, process.cwd(), '')
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL
  const site = env.VITE_SITE_URL || (vercel ? `https://${vercel}` : '')
  // index.html's %VITE_SITE_URL% (og:image) reads the env Vite loads after this runs, so a Vercel-only build needs it here.
  process.env.VITE_SITE_URL = site
  return {
    plugins: [react(), tailwindcss(), icsFile(site)],
    test: {
      // createClient throws on a missing URL, and time.ts imports the client at load.
      env: { VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_ANON_KEY: 'test' },
    },
  }
})
