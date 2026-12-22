import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { gift, treeFine } from '../../design/art'
import { StickerPick } from '../../design/StickerPick'
import { Art, Icon } from '../../design/Svg'
import {
  DRAFT_PROBLEM_MESSAGE,
  GIFT_LETTER_MAX,
  GIFT_LOOK,
  GIFT_PHOTO_MAX,
  GIFT_PRESETS,
  GIFT_STICKER_MAX,
  type InsideTab,
  giftHex,
  YOUTUBE_FAILURE_MESSAGE,
  youtubeThumbnail,
  type GiftColor,
  type GiftDraft,
  type GiftPhoto,
  type YoutubeFailure,
} from './gift'
import { StickerArt, type Pen } from './GiftBoxArt'
import { hexToHsl, hslToHex, isHex, keepColor, PALETTE, PEN_COLORS_MAX, TOOLS, type Hsl } from './strokes'

// The step bodies of the gift editor. They hold no state: GiftForm keeps it all, so a photo still uploading or a
// song still being looked up survives a move to another step.


const INSIDE_LABEL: Record<InsideTab, string> = { letter: '편지', photo: '사진', music: '음반' }

function Swatches({
  colors,
  value,
  disabled,
  onPick,
}: {
  colors: readonly GiftColor[]
  value: string
  disabled: boolean
  onPick(id: string): void
}) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button key={c.id} type="button" className="swatch" aria-pressed={value === c.id} disabled={disabled} onClick={() => onPick(c.id)}>
          <i style={{ background: c.hex }} />
          {c.label}
        </button>
      ))}
    </div>
  )
}

export function BoxStep({
  draft,
  disabled,
  onEdit,
}: {
  draft: GiftDraft
  disabled: boolean
  onEdit(next: Partial<GiftDraft>): void
}) {
  return (
    <div>
      <div className="panel">
        <h3>기본 상자</h3>
        <div className="swatches">
          {GIFT_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="swatch"
              aria-pressed={draft.boxColor === p.box && draft.ribbonColor === p.ribbon}
              disabled={disabled}
              onClick={() => onEdit({ boxColor: p.box, ribbonColor: p.ribbon })}
            >
              <Art html={gift(giftHex('box', p.box), giftHex('ribbon', p.ribbon), 34, 1)} />
              {p.label}
            </button>
          ))}
        </div>
        <p className="muted small" style={{ margin: '8px 0 0' }}>
          고른 뒤 아래에서 상자·리본 색을 따로 바꿀 수 있어요
        </p>
      </div>
      <div className="panel">
        <h3>상자 색</h3>
        <Swatches colors={GIFT_LOOK.box} value={draft.boxColor} disabled={disabled} onPick={(boxColor) => onEdit({ boxColor })} />
      </div>
      <div className="panel">
        <h3>리본 색</h3>
        <Swatches colors={GIFT_LOOK.ribbon} value={draft.ribbonColor} disabled={disabled} onPick={(ribbonColor) => onEdit({ ribbonColor })} />
      </div>
    </div>
  )
}

const SIZE_LABELS = ['가늘게', '보통', '굵게']
const SIZE_DOTS = [5, 9, 15]
const ARROW = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const PEN_COLORS_KEY = 'gift-pen-palette'
const DEFAULT_COLORS = PALETTE.map(([hex]) => hex)

// The palette as the user left it on this device, or the default 8 colors.
function readPenColors(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(PEN_COLORS_KEY) ?? 'null')
    const colors = Array.isArray(kept) ? kept.filter(isHex).slice(0, PEN_COLORS_MAX) : []
    return colors.length ? colors : DEFAULT_COLORS
  } catch {
    return DEFAULT_COLORS
  }
}

// at is the color being changed; null adds one.
type Mixing = { at: number | null; hsl: Hsl; code: string }

const startMix = (hex: string, at: number | null): Mixing => ({ at, hsl: hexToHsl(hex), code: hex })

function PenColors({ pen, disabled, onPen }: { pen: Pen; disabled: boolean; onPen(next: Partial<Pen>): void }) {
  const [colors, setColors] = useState(readPenColors)
  const [mixing, setMixing] = useState<Mixing | null>(null)
  useEffect(() => localStorage.setItem(PEN_COLORS_KEY, JSON.stringify(colors)), [colors])
  // Picking a color while erasing means the user wants to draw again.
  const draw = (hex: string) => onPen({ color: hex, ...(pen.tool === 'eraser' && { tool: 'crayon' }) })
  const done = (hex: string) => {
    draw(hex)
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
      <div className={`palette twelve ${pen.tool === 'eraser' ? 'dim' : ''}`} role="group" aria-label="색">
        {colors.map((hex, at) => {
          const label = PALETTE.find(([c]) => c === hex)?.[1] ?? `색 ${at + 1}`
          return (
            <button
              key={at}
              type="button"
              className="dot"
              aria-pressed={mixing ? mixing.at === at : pen.color === hex}
              aria-label={label}
              title={label}
              disabled={disabled}
              style={{ '--c': mixing?.at === at ? mixed : hex } as CSSProperties}
              onClick={() => {
                // A second tap on the color in use opens it for changing.
                if (!mixing && pen.color === hex && pen.tool !== 'eraser') setMixing(startMix(hex, at))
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
            onClick={() => setMixing(mixing?.at === null ? null : startMix(pen.color, null))}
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

export function DecoStep({
  deco,
  pen,
  stickerCount,
  canUndo,
  canRedo,
  canClear,
  disabled,
  onDeco,
  onPen,
  onUndo,
  onRedo,
  onClear,
  onSticker,
  onDropSticker,
}: {
  deco: 'draw' | 'sticker'
  pen: Pen
  stickerCount: number
  canUndo: boolean
  canRedo: boolean
  canClear: boolean
  disabled: boolean
  onDeco(next: 'draw' | 'sticker'): void
  onPen(next: Partial<Pen>): void
  onUndo(): void
  onRedo(): void
  onClear(): void
  onSticker(id: string): void
  onDropSticker(id: string, clientX: number, clientY: number): void
}) {
  const full = stickerCount >= GIFT_STICKER_MAX
  return (
    <>
      <div className="seg" role="group" aria-label="꾸미기 방식">
        <button type="button" aria-pressed={deco === 'draw'} onClick={() => onDeco('draw')}>
          그리기
        </button>
        <button type="button" aria-pressed={deco === 'sticker'} onClick={() => onDeco('sticker')}>
          스티커 {stickerCount}/{GIFT_STICKER_MAX}
        </button>
      </div>
      {deco === 'draw' ? (
        <div className="drawbar">
          <div className="row between">
            <div className="seg tools" role="group" aria-label="도구">
              {TOOLS.map(([tool, label]) => (
                <button key={tool} type="button" aria-pressed={pen.tool === tool} disabled={disabled} onClick={() => onPen({ tool })}>
                  {label}
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="iconbtn" aria-label="되돌리기" disabled={disabled || !canUndo} onClick={onUndo}>
                <svg viewBox="0 0 24 24" width="18" height="18" {...ARROW}>
                  <path d="M9 14L4 9l5-5" />
                  <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
                </svg>
              </button>
              <button type="button" className="iconbtn" aria-label="다시 하기" disabled={disabled || !canRedo} onClick={onRedo}>
                <svg viewBox="0 0 24 24" width="18" height="18" {...ARROW}>
                  <path d="M15 14l5-5-5-5" />
                  <path d="M20 9H10a6 6 0 0 0 0 12h3" />
                </svg>
              </button>
            </div>
          </div>
          <PenColors pen={pen} disabled={disabled} onPen={onPen} />
          <div className="row between">
            <div className="sizes" role="group" aria-label="굵기">
              {SIZE_LABELS.map((label, size) => (
                <button key={label} type="button" aria-pressed={pen.size === size} aria-label={label} disabled={disabled} onClick={() => onPen({ size })}>
                  <i style={{ width: SIZE_DOTS[size], height: SIZE_DOTS[size], background: pen.tool === 'eraser' ? 'var(--ink-2)' : pen.color }} />
                </button>
              ))}
            </div>
            <button type="button" className="btn sm" disabled={disabled || !canClear} onClick={onClear}>
              모두 지우기
            </button>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            상자 겉면에만 그려져요 · 안 그려도 괜찮아요
          </p>
        </div>
      ) : (
        <div className="panel">
          <h3 className="row between">
            <span>스티커</span>
            <span className={`count tnum ${full ? 'over' : ''}`}>
              {stickerCount} / {GIFT_STICKER_MAX}
            </span>
          </h3>
          <div className="swatches">
            {GIFT_LOOK.stickers
              .filter((s) => !s.emoji)
              .map((s) => (
                <StickerPick
                  key={s.id}
                  art={<StickerArt id={s.id} />}
                  label={s.label}
                  disabled={disabled || full}
                  onPick={() => onSticker(s.id)}
                  onDrop={(x, y) => onDropSticker(s.id, x, y)}
                />
              ))}
          </div>
          <p className="muted small" style={{ margin: '8px 0 0' }}>
            눌러서 붙이거나 상자 위로 끌어다 놓아요. 붙인 스티커는 끌어서 옮기고, ↻를 돌려 방향을 바꾸고, 길게 누르면 떼어져요.
          </p>
        </div>
      )}
    </>
  )
}

export function InsideTabs({
  tabs,
  tab,
  draft,
  onTab,
}: {
  tabs: InsideTab[]
  tab: InsideTab
  draft: GiftDraft
  onTab(next: InsideTab): void
}) {
  const mark: Record<InsideTab, string> = {
    letter: draft.letter.trim() ? ' ✓' : '',
    photo: draft.photos.length ? ` ${draft.photos.length}` : '',
    music: draft.music ? ' ✓' : '',
  }
  return (
    <div className="seg" role="tablist" aria-label="선물 속">
      {tabs.map((t) => (
        // aria-pressed is what the design's .seg rule lights up; aria-selected is what a tab means.
        <button key={t} type="button" role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => onTab(t)}>
          {INSIDE_LABEL[t]}
          {mark[t]}
        </button>
      ))}
    </div>
  )
}

export function LetterPane({
  letter,
  length,
  to,
  from,
  locked,
  putLabel,
  onChange,
  onPut,
}: {
  letter: string
  length: number
  to: string
  from: string
  locked: boolean
  // null hides 편지 넣기 (the read-only page).
  putLabel: string | null
  onChange(letter: string): void
  onPut(): void
}) {
  return (
    <div role="tabpanel" aria-label="편지" className="stack">
      <div className="field">
        <span>
          <label htmlFor="gift-letter">편지</label>
          <span className={`count tnum ${length > GIFT_LETTER_MAX ? 'over' : ''}`}>
            {length} / {GIFT_LETTER_MAX}
          </span>
        </span>
        <div className="paper">
          <div className="to">To. {to}</div>
          {/* No maxLength: it counts UTF-16 units and would cut emoji letters short; validateGift counts code points. */}
          <textarea
            id="gift-letter"
            className="lines"
            rows={7}
            value={letter}
            onChange={(e) => onChange(e.target.value)}
            readOnly={locked}
            placeholder="선물에 넣을 편지를 써 주세요"
          />
          <div className="from">from. {from}</div>
        </div>
      </div>
      {putLabel && (
        <button type="button" className="btn block" disabled={locked || !letter.trim()} onClick={onPut}>
          ✉️ {putLabel}
        </button>
      )}
    </div>
  )
}

const TILE = { width: 64, height: 64, borderRadius: 12 } as const

export function PhotoPane({
  photos,
  note,
  locked,
  onPick,
  onRetry,
  onRemove,
}: {
  photos: GiftPhoto[]
  note: 'over_limit' | 'unreadable' | null
  locked: boolean
  onPick(e: ChangeEvent<HTMLInputElement>): void
  onRetry(photo: Extract<GiftPhoto, { status: 'failed' }>): void
  onRemove(photo: GiftPhoto): void
}) {
  return (
    <div role="tabpanel" aria-label="사진" className="panel">
      <h3 className="row between">
        <span>사진</span>
        <span className="count tnum">
          {photos.length} / {GIFT_PHOTO_MAX}
        </span>
      </h3>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {photos.map((p) => (
          <div key={p.key} className="grid place-items-center bg-white/5" style={{ ...TILE, position: 'relative' }}>
            {p.preview ? (
              <img src={p.preview} alt="" className="absolute inset-0 size-full object-cover" style={{ borderRadius: 12 }} />
            ) : (
              <span className="muted small">사진</span>
            )}
            {p.status === 'uploading' && (
              <span role="status" className="small absolute inset-0 grid place-items-center bg-black/60" style={{ borderRadius: 12 }}>
                올리는 중
              </span>
            )}
            {p.status === 'failed' && !locked && (
              <button
                type="button"
                onClick={() => onRetry(p)}
                className="small absolute inset-0 grid place-items-center border-0 bg-black/60 text-inherit"
                style={{ borderRadius: 12 }}
              >
                다시 올리기
              </button>
            )}
            {!locked && (
              <button
                type="button"
                className="iconbtn"
                aria-label="사진 지우기"
                onClick={() => onRemove(p)}
                style={{ position: 'absolute', right: -8, top: -8, width: 24, height: 24, background: 'var(--tip)' }}
              >
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
        {!locked && photos.length < GIFT_PHOTO_MAX && (
          <label
            aria-label="사진 추가"
            className="grid cursor-pointer place-items-center"
            style={{ ...TILE, border: '1px dashed var(--line-strong)', color: 'var(--muted)' }}
          >
            <Icon name="photo" style={{ width: 22 }} />
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={onPick} className="sr" />
          </label>
        )}
      </div>
      <p className="muted small" style={{ margin: '8px 0 0' }}>
        기프티콘도 사진으로 넣을 수 있어요
      </p>
      {note && (
        <p role="status" className="small" style={{ color: 'var(--holly)', margin: '6px 0 0' }}>
          {note === 'over_limit' ? DRAFT_PROBLEM_MESSAGE.too_many_photos : '사진을 불러오지 못했어요'}
        </p>
      )}
    </div>
  )
}

export function MusicPane({
  music,
  url,
  checking,
  failure,
  locked,
  onUrl,
  onCheck,
  onRemove,
}: {
  music: GiftDraft['music']
  url: string
  checking: boolean
  failure: YoutubeFailure | null
  locked: boolean
  onUrl(url: string): void
  onCheck(): void
  onRemove(): void
}) {
  return (
    <div role="tabpanel" aria-label="음반" className="panel stack">
      <h3 style={{ margin: 0 }}>음반 · 1곡</h3>
      {music ? (
        <div className="row" style={{ gap: 10 }}>
          <img src={youtubeThumbnail(music.videoId)} alt="" className="object-cover" style={{ width: 96, aspectRatio: '16/9', borderRadius: 8, flex: 'none' }} />
          <div className="grow">
            <div className="truncate">{music.meta?.title ?? '넣어 둔 노래'}</div>
            {music.meta && <div className="muted small truncate">{music.meta.author}</div>}
          </div>
          {!locked && (
            <button type="button" className="iconbtn" aria-label="음반 빼기" onClick={onRemove}>
              <Icon name="close" />
            </button>
          )}
        </div>
      ) : (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            onCheck()
          }}
        >
          <input
            className="input grow"
            type="text"
            inputMode="url"
            value={url}
            onChange={(e) => onUrl(e.target.value)}
            readOnly={locked}
            aria-label="YouTube 링크"
            aria-invalid={failure !== null}
            placeholder="YouTube 링크 붙여넣기"
          />
          <button type="submit" className="btn" disabled={locked || checking || !url.trim()}>
            {checking ? '확인 중…' : '확인'}
          </button>
        </form>
      )}
      {failure && (
        <div role="alert" className="small" style={{ color: 'var(--holly)' }}>
          {YOUTUBE_FAILURE_MESSAGE[failure]}
        </div>
      )}
    </div>
  )
}

// What drops into the box on the 속 채우기 step, drawn like the rest of the art.
const PUT_ITEM: Record<InsideTab, string> = {
  letter: `<svg viewBox="0 0 60 42" aria-hidden="true"><g filter="url(#crayon)"><rect x="2" y="2" width="56" height="38" rx="3" fill="#f4efe4" stroke="#8a7a5c" stroke-width="2.2"/><path d="M3 4L30 24L57 4" fill="none" stroke="#8a7a5c" stroke-width="2.4"/><path d="M3 39L22 20M57 39L38 20" stroke="#b8a888" stroke-width="1.6"/><circle cx="30" cy="24" r="5.5" fill="#c63428"/></g></svg>`,
  photo: `<svg viewBox="0 0 48 56" aria-hidden="true"><g filter="url(#crayon)" transform="rotate(-6 24 28)"><rect x="2" y="2" width="44" height="52" rx="2" fill="#fbfaf6" stroke="#d8d2c4"/><rect x="6" y="6" width="36" height="34" fill="#3a6a8c"/><circle cx="32" cy="14" r="4" fill="#f6e7b8"/><path d="M6 36l10-10 8 7 6-5 12 10v2H6z" fill="#1f5a42"/></g></svg>`,
  music: `<svg viewBox="0 0 56 56" aria-hidden="true"><g filter="url(#crayon)"><circle cx="28" cy="28" r="26" fill="#141b28"/><circle cx="28" cy="28" r="20" fill="none" stroke="#2a3446" stroke-width="1"/><circle cx="28" cy="28" r="14" fill="none" stroke="#2a3446" stroke-width="1"/><circle cx="28" cy="28" r="8" fill="#f2c46d"/><circle cx="28" cy="28" r="2" fill="#141b28"/></g></svg>`,
}

// The lid opens, the item falls in, the lid closes and the box lands. GiftForm steps through the phases.
export type Putting = { kind: InsideTab; phase: 'open' | 'drop' | 'thud' }

export function PutBox({
  putting,
  tally,
  children,
}: {
  putting: Putting | null
  // What is in the box so far; an empty label is shown as "아직".
  tally: { label: string; on: boolean }[]
  children: ReactNode
}) {
  const lid = putting && putting.phase !== 'thud' ? 'open' : ''
  return (
    <div className="putwrap">
      <div className={`putbox ${lid} ${putting?.phase === 'thud' ? 'thud' : ''}`}>
        {children}
        {putting?.phase === 'drop' && (
          <div className={`putitem ${putting.kind} drop`}>
            <Art html={PUT_ITEM[putting.kind]} />
          </div>
        )}
      </div>
      <div className="intally" aria-label="상자 속">
        {tally.map((t) => (
          <span key={t.label} className={`chip ${t.on ? 'gold' : ''}`}>
            {t.label}
            {!t.on && ' · 아직'}
          </span>
        ))}
      </div>
    </div>
  )
}

const DROP_MS = 1500
const DROP_TREE = treeFine({ seed: 71, cx: 80, top: 6, h: 150, w: 118, tiers: 4, density: 0.9, snow: 0.6 })

// FE-10: after a gift is placed, its box drops under the tree for 1.5s. A tap skips it.
export function GiftDrop({ box, onDone }: { box: ReactNode; onDone(): void }) {
  const done = useRef(onDone)
  useEffect(() => {
    const timer = setTimeout(() => done.current(), DROP_MS)
    return () => clearTimeout(timer)
  }, [])
  const shell = document.getElementById('shell')
  if (!shell) return null
  return createPortal(
    <div className="giftdrop" role="status" onClick={onDone}>
      <div className="gd-tree">
        <svg viewBox="0 0 160 190" aria-hidden="true">
          <Art html={DROP_TREE} />
        </svg>
      </div>
      <div className="gd-box">{box}</div>
      <div className="gd-msg pen">선물을 트리 아래에 놓았어요</div>
      <div className="gd-skip small">눌러서 건너뛰기</div>
    </div>,
    shell,
  )
}
