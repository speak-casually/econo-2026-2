import { useState } from 'react'
import { BoxStage } from '../GiftBox3D'
import { DrawingPad } from '../DrawingPad'
import { newDrawing, forgetDrawing } from '../drawings'
import { FACE_LABEL, FACE_ROT, FACES, faceSize, type FaceName } from '../boxShape'
import { draftArt, giftColor, withDrawing } from '../gift'
import type { StepProps } from './types'

const PENS = ['#234A45', '#E0485F', '#E0B94F', '#5FAF93', '#FFFFFF'] as const
const PEN_LABEL = ['짙은 초록', '빨강', '노랑', '연두', '흰색']

// A canvas this much bigger than the face is in box units, so strokes stay smooth on a phone.
const PAD_ZOOM = 1.5

const STATUS_NOTE = {
  pending: '다음 단계로 가면 올려요',
  uploading: '올리는 중이에요',
  failed: '올리지 못했어요',
  ready: '',
} as const

export function FaceStep({ draft, edit, rotY, onRotate, retry }: StepProps & { retry(): void }) {
  const [face, setFace] = useState<FaceName>('front')
  const [pen, setPen] = useState<string>(PENS[0])
  // A new key starts the pad blank; the clear button bumps it.
  const [wipes, setWipes] = useState(0)
  const [w, h] = faceSize(draft.size, face)
  const drawing = draft.faces[face]

  function pick(next: FaceName) {
    setFace(next)
    onRotate(() => FACE_ROT[next])
  }

  return (
    <>
      <BoxStage art={draftArt(draft)} rotY={rotY} onRotate={onRotate} height={280} />
      <div role="group" aria-label="그릴 면" className="flex flex-wrap gap-2">
        {FACES.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={face === f.id}
            onClick={() => pick(f.id)}
            className={`min-h-11 rounded-lg border px-3 text-sm ${face === f.id ? 'border-primary bg-primary-soft ring-2 ring-primary-line' : ''}`}
          >
            {f.label}
            {draft.faces[f.id] && (
              <>
                <span aria-hidden> ●</span>
                <span className="sr-only"> 그림 있음</span>
              </>
            )}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        {FACE_LABEL[face]} 크기 {w} × {h}
      </p>
      <div className="flex justify-center">
        <DrawingPad
          key={`${face}:${wipes}`}
          width={Math.round(w * PAD_ZOOM)}
          height={Math.round(h * PAD_ZOOM)}
          color={pen}
          initialUrl={drawing?.url}
          label={`${FACE_LABEL[face]}에 그리기`}
          onDraw={(png) => edit({ faces: { ...draft.faces, [face]: newDrawing(draft.faces[face], png) } })}
          className={`rounded-lg ring-2 ring-line ${giftColor('box', draft.boxColor).swatch}`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="펜 색">
        {PENS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={`펜 ${PEN_LABEL[i]}`}
            aria-pressed={pen === c}
            onClick={() => setPen(c)}
            className={`size-11 rounded-full border-2 ${pen === c ? 'border-primary ring-2 ring-primary-line' : 'border-line'}`}
            style={{ background: c }}
          />
        ))}
        <button
          type="button"
          disabled={!drawing}
          onClick={() => {
            forgetDrawing(drawing)
            edit(withDrawing(draft, face, null))
            setWipes((n) => n + 1)
          }}
          className="ml-auto min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50"
        >
          지우기
        </button>
      </div>
      {drawing && drawing.status !== 'ready' && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          {STATUS_NOTE[drawing.status]}
          {drawing.status === 'failed' && (
            <button type="button" onClick={retry} className="rounded-lg border px-3 py-1">
              다시 올리기
            </button>
          )}
        </p>
      )}
    </>
  )
}
