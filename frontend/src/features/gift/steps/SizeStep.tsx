import { BoxStage } from '../GiftBox3D'
import { BOX_DIM, clampDim, type BoxSize } from '../boxShape'
import { draftArt } from '../gift'
import type { StepProps } from './types'

const DIMS: { key: keyof BoxSize; label: string }[] = [
  { key: 'w', label: '가로' },
  { key: 'd', label: '세로' },
  { key: 'h', label: '높이' },
]

export function SizeStep({ draft, edit, rotY, onRotate }: StepProps) {
  return (
    <>
      <BoxStage art={draftArt(draft)} rotY={rotY} onRotate={onRotate} />
      <div className="flex flex-col gap-2">
        {DIMS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-3">
            <span className="w-10 shrink-0">{label}</span>
            <input
              type="range"
              min={BOX_DIM.min}
              max={BOX_DIM.max}
              value={draft.size[key]}
              onChange={(e) => edit({ size: { ...draft.size, [key]: clampDim(Number(e.target.value)) } })}
              className="h-11 min-w-0 flex-1 accent-accent"
            />
            <output className="w-9 shrink-0 text-right tabular-nums text-subtle">{draft.size[key]}</output>
          </label>
        ))}
      </div>
      <p className="text-xs text-muted">너무 납작하거나 긴 상자는 트리 옆에서 어색할 수 있어요</p>
    </>
  )
}
