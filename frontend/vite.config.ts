/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { buildIcs, ICS_FILE_NAME, ICS_OPEN_AT } from './src/features/notify/calendar.ts'

// Served as a real file (text/calendar) so in-app browsers open it; see ICS_OPEN_AT.
function icsFile(): Plugin {
  const site = () =>
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    'http://localhost:5173'
  return {
    name: 'ics-file',
    configureServer(server) {
      server.middlewares.use(`/${ICS_FILE_NAME}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
        res.end(buildIcs(site(), ICS_OPEN_AT, new Date()))
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: ICS_FILE_NAME, source: buildIcs(site(), ICS_OPEN_AT, new Date()) })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), icsFile()],
  test: {
    // createClient throws on a missing URL, and time.ts imports the client at load.
    env: { VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_ANON_KEY: 'test' },
  },
})
