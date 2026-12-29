/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { tossTheme } from './toss-theme.ts'

export default defineConfig(({ mode }) => {
  // '' loads every variable, so VERCEL_PROJECT_PRODUCTION_URL from the Vercel build counts too.
  const env = loadEnv(mode, process.cwd(), '')
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL
  const site = env.VITE_SITE_URL || (vercel ? `https://${vercel}` : '')
  // index.html's %VITE_SITE_URL% (og:image) reads the env Vite loads after this runs, so a Vercel-only build needs it here.
  process.env.VITE_SITE_URL = site
  return {
    plugins: [react(), tailwindcss(), mode === 'toss' && tossTheme],
    test: {
      // createClient throws on a missing URL, and time.ts imports the client at load.
      env: { VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_ANON_KEY: 'test' },
    },
  }
})
