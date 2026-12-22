import { useEffect, useState, type ChangeEvent, type CSSProperties } from 'react'
import { hexToHsl, hslToHex, isHex, keepColor, PEN_COLORS_MAX, type Hsl } from './penColors'

type Named = { color: string; label: string }

// The palette as the user left it on this device, or the editor's defaults.
function readColors(key: string, defaults: readonly Named[]): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    const colors = Array.isArray(kept) ? kept.filter(isHex).slice(0, PEN_COLORS_MAX) : []
    if (colors.length) return colors
  } catch {
    // An unreadable palette falls back to the defaults.
  }
  return defaults.map((d) => d.color)
}

// at is the color being changed; null adds one.
type Mixing = { at: number | null; hsl: Hsl; code: string }

const startMix = (hex: string, at: number | null): Mixing => ({ at, hsl: hexToHsl(hex), code: hex })

// A drawing editor's palette: tap a color to draw with it, tap the one in use again to change it, + to add one.
// The palette is kept on this device under storageKey.
export function PenColors({
  storageKey,
  defaults,
  color,
  erasing,
  disabled = false,
  onColor,
}: {
  storageKey: string
  defaults: readonly Named[]
  color: string
  erasing: boolean
  disabled?: boolean
  onColor(hex: string): void
}) {
  const [colors, setColors] = useState(() => readColors(storageKey, defaults))
  const [mixing, setMixing] = useState<Mixing | null>(null)
  useEffect(() => localStorage.setItem(storageKey, JSON.stringify(colors)), [storageKey, colors])
  const done = (hex: string) => {
    onColor(hex)
    setMixing(null)
  }
  const mixed = mixing && hslToHex(mixing.hsl)
  const slide = (i: 0 | 1 | 2) => (e: ChangeEvent<HTMLInputElement>) =>
    setMixing((m) => {
      if (!m) return m
      const hsl = m.hsl.with(i, Number(e.target.value)) as Hsl
      return { ...m, hsl, code: hslToHex(hsl) }
    })
  const [h, sat, l] = mixing?.hsl ?? [0, 0, 0]
  // Near black or white every saturation looks the same, so the 선명도 bar is painted at a middle lightness.
  const shown = Math.min(65, Math.max(35, l))
  const track = (background: string) => ({ '--track': background, '--c': mixed }) as CSSProperties
  return (
    <>
      <div className={`palette twelve ${erasing ? 'dim' : ''}`} role="group" aria-label="색">
        {colors.map((hex, at) => {
          const label = defaults.find((d) => d.color === hex)?.label ?? `색 ${at + 1}`
          return (
            <button
              key={at}
              type="button"
              className="dot"
              aria-pressed={mixing ? mixing.at === at : color === hex}
              aria-label={label}
              title={label}
              disabled={disabled}
              style={{ '--c': mixing?.at === at ? mixed : hex } as CSSProperties}
              onClick={() => {
                // A second tap on the color in use opens it for changing.
                if (!mixing && color === hex && !erasing) setMixing(startMix(hex, at))
                else done(hex)
              }}
            />
          )
        })}
        {colors.length < PEN_COLORS_MAX && (
          <button
            type="button"
            className="dot add"
            aria-label="색깔 추가"
            aria-pressed={mixing?.at === null}
            title="색깔 추가"
            disabled={disabled}
            onClick={() => setMixing(mixing?.at === null ? null : startMix(color, null))}
          >
            +
          </button>
        )}
      </div>
      {mixing && mixed ? (
        <div className="mixer" role="group" aria-label={mixing.at === null ? '색깔 추가' : '색깔 변경'}>
          <div className="row between">
            <span className="small">{mixing.at === null ? '색깔 추가' : '색깔 변경'}</span>
            <label className="code">
              <i style={{ background: mixed }} />
              <input
                value={mixing.code}
                maxLength={7}
                spellCheck={false}
                autoCapitalize="off"
                aria-label="색 코드"
                onChange={(e) => {
                  const code = '#' + e.target.value.replace(/[^0-9a-f]/gi, '').slice(0, 6)
                  setMixing((m) => m && { ...m, code, hsl: isHex(code) ? hexToHsl(code) : m.hsl })
                }}
              />
            </label>
          </div>
          <label className="bar">
            <span>색</span>
            <input type="range" min={0} max={359} value={h} onChange={slide(0)} style={track('linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)')} />
          </label>
          <label className="bar">
            <span>선명도</span>
            <input type="range" min={0} max={100} value={sat} onChange={slide(1)} style={track(`linear-gradient(90deg, hsl(${h} 0% ${shown}%), hsl(${h} 100% ${shown}%))`)} />
          </label>
          <label className="bar">
            <span>밝기</span>
            <input type="range" min={5} max={95} value={l} onChange={slide(2)} style={track(`linear-gradient(90deg, hsl(${h} ${sat}% 5%), hsl(${h} ${sat}% 50%), hsl(${h} ${sat}% 95%))`)} />
          </label>
          <div className="row" style={{ gap: 6 }}>
            {mixing.at !== null && colors.length > 1 && (
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  const rest = colors.filter((_, i) => i !== mixing.at)
                  setColors(rest)
                  done(rest[0])
                }}
              >
                삭제
              </button>
            )}
            <span style={{ flex: 1 }} />
            <button type="button" className="btn sm ghost" onClick={() => setMixing(null)}>
              취소
            </button>
            <button
              type="button"
              className="btn sm primary"
              onClick={() => {
                setColors((c) => keepColor(c, mixed, mixing.at))
                done(mixed)
              }}
            >
              {mixing.at === null ? '추가' : '변경'}
            </button>
          </div>
        </div>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>
          쓰고 있는 색을 한 번 더 누르면 바꿀 수 있어요
        </p>
      )}
    </>
  )
}
