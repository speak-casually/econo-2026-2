import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// WCAG 2 contrast for the palette in index.css; body text needs 4.5:1.
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')
const hex = (name: string): string => {
  if (name.startsWith('#')) return name
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6}|var\\(--color-([\\w-]+)\\))`, 'i'))
  if (!m) throw new Error(`no --color-${name}`)
  return m[2] ? (m[2] === 'white' ? '#ffffff' : hex(m[2])) : m[1]
}
const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(hex(a)), luminance(hex(b))].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

it('keeps white text on the primary color and primary text on snow readable', () => {
  expect(contrast('primary-foreground', 'primary')).toBeGreaterThanOrEqual(4.5)
  expect(contrast('primary', 'snow')).toBeGreaterThanOrEqual(4.5)
  expect(contrast('primary', 'surface')).toBeGreaterThanOrEqual(4.5)
  // The home banner's action link sits on bg-notice, Tailwind's yellow-50 (#fefce8).
  expect(contrast('primary', '#fefce8')).toBeGreaterThanOrEqual(4.5)
})
