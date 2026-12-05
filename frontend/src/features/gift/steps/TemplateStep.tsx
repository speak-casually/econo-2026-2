import { BoxStage } from '../GiftBox3D'
import { addSticker, applyTemplate, draftArt, giftColor, GIFT_LOOK, GIFT_STICKER_MAX, NO_RIBBON, TEMPLATES, templateOf } from '../gift'
import type { StepProps } from './types'

// A template in miniature: a box with its lid, and its ribbon if it has one.
function Mini({ box, ribbon }: { box: string; ribbon: string }) {
  const body = giftColor('box', box).swatch
  return (
    <span aria-hidden className="relative block h-10 w-12">
      <span className={`absolute inset-x-1 top-3 bottom-0 rounded-sm border border-black/15 ${body}`} />
      <span className={`absolute inset-x-0 top-1 h-3 rounded-sm border border-black/15 ${body}`} />
      {ribbon !== NO_RIBBON && <span className={`absolute inset-y-1 left-1/2 w-1.5 -translate-x-1/2 ${giftColor('ribbon', ribbon).swatch}`} />}
    </span>
  )
}

const emoji = (id: string) => GIFT_LOOK.stickers.find((s) => s.id === id)?.emoji

export function TemplateStep({ draft, edit, rotY, onRotate }: StepProps) {
  const picked = templateOf(draft.boxColor, draft.ribbonColor)
  return (
    <>
      <BoxStage art={draftArt(draft)} rotY={rotY} onRotate={onRotate} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">상자</legend>
        <div className="grid grid-cols-3 gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={picked?.id === t.id}
              onClick={() => edit(applyTemplate(draft, t.id))}
              className={`flex flex-col items-center gap-1.5 rounded-lg border px-1 py-3 text-center text-xs ${
                picked?.id === t.id ? 'border-primary bg-primary-soft ring-2 ring-primary-line' : ''
              }`}
            >
              <Mini box={t.box} ribbon={t.ribbon} />
              {t.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">
          스티커 <span className="text-sm font-normal text-muted">{draft.stickers.length}/{GIFT_STICKER_MAX}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {GIFT_LOOK.stickers.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label={`${s.emoji} 스티커 붙이기`}
              disabled={draft.stickers.length >= GIFT_STICKER_MAX}
              onClick={() => edit({ stickers: addSticker(draft.stickers, s.id) })}
              className="size-11 rounded-lg border text-xl disabled:opacity-50"
            >
              {s.emoji}
            </button>
          ))}
        </div>
        {draft.stickers.length > 0 && (
          <>
            <p className="text-xs text-muted">스티커는 상자 앞면에 붙어요. 누르면 떼어져요</p>
            <div className="flex flex-wrap gap-1.5">
              {draft.stickers.map((s, i) => (
                <button
                  key={`${i}:${s.id}`}
                  type="button"
                  aria-label={`${emoji(s.id)} 스티커 떼기`}
                  onClick={() => edit({ stickers: draft.stickers.filter((_, j) => j !== i) })}
                  className="size-9 rounded-lg bg-field text-lg"
                >
                  {emoji(s.id)}
                </button>
              ))}
            </div>
          </>
        )}
      </fieldset>
    </>
  )
}
