// A pen palette starts with an editor's default colors; the user can change any of them and add more, up to 12.
export const PEN_COLORS_MAX = 12

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

// at is the color being changed; null adds a new one unless it is already kept or the palette is full.
export const keepColor = (colors: readonly string[], hex: string, at: number | null): string[] =>
  at !== null ? colors.map((c, i) => (i === at ? hex : c))
  : colors.includes(hex) || colors.length >= PEN_COLORS_MAX ? [...colors]
  : [...colors, hex]

// The mixer works in hue 0-359, saturation and lightness 0-100.
export type Hsl = [h: number, s: number, l: number]

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return [0, 0, Math.round(l * 100)]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)]
}

export function hslToHex([h, s, l]: Hsl): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

// A palette's default colors, each with a name to show while it is unchanged.
export type NamedColor = { color: string; label: string }

// The palette as the user left it on this device, or the editor's defaults. An editor starts its pen on the first.
export function readColors(key: string, defaults: readonly NamedColor[]): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    const colors = Array.isArray(kept) ? kept.filter(isHex).slice(0, PEN_COLORS_MAX) : []
    if (colors.length) return colors
  } catch {
    // An unreadable palette falls back to the defaults.
  }
  return defaults.map((d) => d.color)
}
