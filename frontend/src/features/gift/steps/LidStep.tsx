import { useState } from 'react'
import { BoxStage } from '../GiftBox3D'
import { draftArt } from '../gift'
import type { StepProps } from './types'

// Only staging: the lid comes down on the finished box. Nothing is saved here, and the box can be watched again.
export function LidStep({ draft, rotY, onRotate }: Pick<StepProps, 'draft' | 'rotY' | 'onRotate'>) {
  const [round, setRound] = useState(0)
  const [closed, setClosed] = useState(false)
  return (
    <>
      <BoxStage
        art={draftArt(draft)}
        rotY={rotY}
        onRotate={onRotate}
        height={400}
        className="pt-24"
        lid={closed ? 'closed' : 'held'}
        closing={{ round, onClosed: () => setClosed(true) }}
        hint={null}
      />
      <p role="status" className="text-center text-subtle">
        {closed ? '포장 끝! 다음 단계로 넘어가요' : '뚜껑을 닫고 있어요'}
      </p>
      <button
        type="button"
        onClick={() => {
          setClosed(false)
          setRound((n) => n + 1)
        }}
        className="self-center rounded-lg border px-4 py-2 text-sm"
      >
        다시 보기
      </button>
    </>
  )
}
