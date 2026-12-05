import { useState } from 'react'
import { countChars } from '../../../lib/text'
import { DrawingPad } from '../DrawingPad'
import { forgetDrawing, newDrawing } from '../drawings'
import { DRAFT_PROBLEM_MESSAGE, GIFT_LETTER_MAX, itemCount, type GiftDraft, type GiftDrawing } from '../gift'
import { LETTER_TEXT, LetterPage } from '../GiftItems'
import { GiftSheet } from '../GiftSheet'
import { fontFamily, LETTER_FONTS, LETTER_PAPERS, LETTER_SIZE, slotFor, type LetterFont, type LetterPaper } from '../layout'

// Letter paper, a font, the text, and a drawing over it. What is drawn goes into the draft as a picture still to
// upload, and nothing changes in the draft until 상자에 넣기.
export function LetterSheet({ draft, edit, onClose }: { draft: GiftDraft; edit(next: Partial<GiftDraft>): void; onClose(): void }) {
  const [text, setText] = useState(draft.letter)
  const [style, setStyle] = useState(draft.letterStyle)
  const [drawing, setDrawing] = useState<GiftDrawing | null>(draft.letterDrawing)
  const [drawMode, setDrawMode] = useState(false)
  // A new key starts the pad blank; the clear button bumps it.
  const [wipes, setWipes] = useState(0)
  const length = countChars(text.trim())
  const problem = !text.trim() ? '편지 글을 써 주세요' : length > GIFT_LETTER_MAX ? DRAFT_PROBLEM_MESSAGE.letter_too_long : null
  // The draft's own picture is still in use until the sheet saves, so only pictures made here are let go.
  const mine = (d: GiftDrawing | null) => (d === draft.letterDrawing ? null : d)

  function save() {
    if (drawing !== draft.letterDrawing) forgetDrawing(draft.letterDrawing)
    // A letter new to the box takes the next free place in the tray; one already there stays where it lies.
    edit({
      letter: text,
      letterStyle: style,
      letterDrawing: drawing,
      ...(draft.letter.trim() ? {} : { letterAt: slotFor(itemCount(draft)) }),
    })
    onClose()
  }

  function cancel() {
    forgetDrawing(mine(drawing))
    onClose()
  }

  return (
    <GiftSheet title="편지 쓰기" onClose={cancel}>
      <div role="group" aria-label="편지지" className="flex flex-wrap gap-2">
        {LETTER_PAPERS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={style.paper === p.id}
            onClick={() => setStyle({ ...style, paper: p.id as LetterPaper })}
            className={`min-h-11 rounded-lg border px-3 text-sm ${style.paper === p.id ? 'border-primary bg-primary-soft ring-2 ring-primary-line' : ''}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          글꼴
          <select
            value={style.font}
            onChange={(e) => setStyle({ ...style, font: e.target.value as LetterFont })}
            className="min-h-11 rounded-lg border bg-surface px-2"
          >
            {LETTER_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          크기
          <input
            type="range"
            min={LETTER_SIZE.min}
            max={LETTER_SIZE.max}
            value={style.size}
            onChange={(e) => setStyle({ ...style, size: Number(e.target.value) })}
            className="h-11 min-w-0 flex-1 accent-accent"
          />
        </label>
      </div>
      <LetterPage paper={style.paper} className="mx-auto" style={{ width: 'min(100%, 39vh)' }}>
        {/* No maxLength: it counts UTF-16 units and would cut emoji letters short; the counter counts code points. */}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={drawMode}
          aria-label="편지 내용"
          placeholder="선물에 넣을 편지를 써 주세요"
          className={`absolute inset-0 size-full resize-none bg-transparent ${LETTER_TEXT} ${drawMode ? 'pointer-events-none' : ''}`}
          style={{ fontFamily: fontFamily(style.font), fontSize: style.size }}
        />
        <DrawingPad
          key={wipes}
          width={450}
          height={600}
          color="#E0485F"
          lineWidth={5}
          initialUrl={drawing?.url}
          label="편지지에 그리기"
          onDraw={(png) => setDrawing(newDrawing(mine(drawing), png))}
          className={`absolute inset-0 size-full ${drawMode ? '' : 'pointer-events-none'}`}
          disabled={!drawMode}
        />
      </LetterPage>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={drawMode}
          onClick={() => setDrawMode(!drawMode)}
          className={`min-h-11 rounded-lg border px-3 text-sm ${drawMode ? 'border-primary bg-primary-soft ring-2 ring-primary-line' : ''}`}
        >
          그리기
        </button>
        <button
          type="button"
          disabled={!drawing}
          onClick={() => {
            forgetDrawing(mine(drawing))
            setDrawing(null)
            setWipes((n) => n + 1)
          }}
          className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50"
        >
          그림 지우기
        </button>
        <span className={`ml-auto text-sm ${length > GIFT_LETTER_MAX ? 'text-danger' : 'text-muted'}`}>
          {length}/{GIFT_LETTER_MAX}
        </span>
      </div>
      {problem && text !== '' && <p className="text-sm text-danger">{problem}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={cancel} className="rounded-lg border px-4 py-3">
          취소
        </button>
        <button type="button" onClick={save} disabled={!!problem} className="flex-1 btn-primary">
          상자에 넣기
        </button>
      </div>
    </GiftSheet>
  )
}
