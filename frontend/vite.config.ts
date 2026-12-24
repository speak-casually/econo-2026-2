/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { existsSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// index.html fetches the home's tree early by its built name, which only the bundle knows.
const treeUrls = (assets: string): Plugin => ({
  name: 'tree-urls',
  transformIndexHtml: {
    order: 'post',
    handler: (html, { bundle }) =>
      html.replace(/__(tree-(?:mobile|desktop)\.webp)__/g, (_, file: string) => {
        const source = `${assets}/${file}`
        if (!bundle) return `/${source}`
        const asset = Object.values(bundle).find((out) => out.type === 'asset' && out.originalFileNames.includes(source))
        if (!asset) throw new Error(`index.html preloads ${source}, which is not in the build`)
        return `/${asset.fileName}`
      }),
  },
})

// `vite build --mode toss`: the bright theme (design/light.css) with the morning pictures (scripts/tree-images.mjs
// --light), for the Apps in Toss bundle. The website's build has none of it.
const tossTheme: Plugin = {
  name: 'toss-theme',
  enforce: 'pre',
  resolveId(source) {
    const file = /\/assets\/([\w-]+\.webp)$/.exec(source)?.[1]
    const bright = file && fileURLToPath(new URL(`src/assets/light/${file}`, import.meta.url))
    return bright && existsSync(bright) ? bright : null
  },
  // public/ is copied whole; the Toss app plays no carols (features/carol/carol.ts).
  writeBundle: ({ dir }) => rmSync(`${dir}/carols`, { recursive: true, force: true }),
  transformIndexHtml: (html) =>
    html.replace('12/25 12:25, 함께 여는 크리스마스 선물', '약속한 날에 함께 여는 선물').replace('숲의 크리스마스 트리와', '숲의 나무와').replace('<html lang="ko">', '<html lang="ko" data-theme="light">').replace('content="#0b1220"', 'content="#f4f8fc"'),
}

export default defineConfig(({ mode }) => {
  // '' loads every variable, so VERCEL_PROJECT_PRODUCTION_URL from the Vercel build counts too.
  const toss = mode === 'toss'
  const env = loadEnv(mode, process.cwd(), '')
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL
  const site = env.VITE_SITE_URL || (vercel ? `https://${vercel}` : '')
  // index.html's %VITE_SITE_URL% (og:image) reads the env Vite loads after this runs, so a Vercel-only build needs it here.
  process.env.VITE_SITE_URL = site
  return {
    plugins: [react(), tailwindcss(), treeUrls(toss ? 'src/assets/light' : 'src/assets'), toss && tossTheme],
    test: {
      // createClient throws on a missing URL, and time.ts imports the client at load.
      env: { VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_ANON_KEY: 'test' },
    },
  }
})
