import { DEFAULT_SPOT } from '../boxShape'
import { draftArt } from '../gift'
import { GiftFloor } from '../GiftFloor'
import type { BoxArt } from '../gift'
import type { Spot } from '../boxShape'
import type { StepProps } from './types'

// owner is the name of the house whose floor this is, null for a manito box and for the all-manito entry, which
// have no house yet. neighbors are the boxes already standing there.
export function PlaceStep({
  draft,
  edit,
  owner,
  neighbors,
}: StepProps & { owner: string | null; neighbors: readonly (BoxArt & { id: string; spot: Spot | null })[] }) {
  return (
    <>
      <GiftFloor
        boxes={neighbors}
        mine={{ art: draftArt(draft), spot: draft.spot ?? DEFAULT_SPOT, onMove: (spot) => edit({ spot }) }}
      />
      <p className="text-sm text-subtle">
        {owner ? `${owner}님의 집 트리 옆이에요. ` : '마니또 선물은 받을 친구가 정해진 뒤 그 집에 놓여요. '}
        바닥(아래쪽 띠) 안에서만 놓을 수 있어요. 끌어서 놓거나 방향키로 옮겨요.
      </p>
      {draft.spot && (draft.spot.x !== DEFAULT_SPOT.x || draft.spot.y !== DEFAULT_SPOT.y) && (
        <button type="button" onClick={() => edit({ spot: DEFAULT_SPOT })} className="self-start rounded-lg border px-3 py-2 text-sm">
          처음 자리로 되돌리기
        </button>
      )}
    </>
  )
}
