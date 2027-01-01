import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

// What `vite build --mode toss` changes about the look: Seollal instead of Christmas. The website's build has none of it.

const src = fileURLToPath(new URL('src/', import.meta.url))
const pictures = `${src}assets/light/`

// Both art modules have a Seollal twin beside them that exports the same names. The twin itself still reads the original.
export const seollalArt: Plugin = {
  name: 'seollal-art',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer || !/\/art$/.test(source) || basename(importer).startsWith('seollal.ts')) return null
    const twin = resolve(dirname(importer), source, '../seollal.ts')
    return twin.startsWith(src) && existsSync(twin) ? twin : null
  },
}

// The words of the pictures, in the order they are replaced. Each pair ends alike (받침), so the particle after it stays
// right. Words that need more than a swap are chosen where they stand, with TOSS or OCCASION.
const WORDS: [string, string][] = [
  ['트리 아래 놓인', '병풍 앞에 놓인'],
  ['내 트리 아래', '내 병풍 앞'],
  ['님의 트리 아래', '님의 병풍 앞'],
  ['공개 트리', '모두의 소나무'],
  ['트리', '소나무'],
  ['선물 상자', '복주머니'],
  ['선물상자', '복주머니'],
  ['상자', '복주머니'],
  ['리본', '끈'],
  ['썰매', '수레'],
  ['크레파스', '붓'],
]
const reword = (text: string): string => WORDS.reduce((s, [from, to]) => s.replaceAll(from, to), text)

export const tossTheme: Plugin[] = [
  seollalArt,
  {
    name: 'toss-theme',
    enforce: 'pre',
    // The pictures scripts/tree-images.mjs --light made.
    resolveId(source) {
      const file = /\/assets\/([\w-]+\.webp)$/.exec(source)?.[1]
      return file && existsSync(pictures + file) ? pictures + file : null
    },
    transform: (code, id) => (id.startsWith(src) && /\.tsx?$/.test(id) ? { code: reword(code), map: null } : null),
    // public/ is copied whole. The Toss app plays no carols (features/carol/carol.ts), has no page to preview in a
    // link, and shows its own icon.
    writeBundle: ({ dir }) => {
      rmSync(`${dir}/carols`, { recursive: true, force: true })
      rmSync(`${dir}/og-image.png`, { force: true })
      writeFileSync(`${dir}/favicon.svg`, readFileSync(`${src}assets/light/favicon.svg`))
    },
    transformIndexHtml: (html) =>
      html
        .replace('12/25 12:25, 함께 여는 크리스마스 선물', '우리가 정한 날 함께 여는 복주머니')
        .replace(/ *<!-- Crawlers need[^]*?og:image:alt[^>]*>\n/, '')
        .replace('family=Gaegu:wght@700&family=Nanum+Pen+Script', 'family=Song+Myung&family=Nanum+Brush+Script&family=Nanum+Pen+Script')
        .replace('<html lang="ko">', '<html lang="ko" data-theme="light">')
        .replace('content="#0b1220"', 'content="#fbf5e7"')
        // Toss's review asks for no pinch zoom. The website keeps it.
        .replace('initial-scale=1.0,', 'initial-scale=1.0, maximum-scale=1, user-scalable=no,'),
  },
]
