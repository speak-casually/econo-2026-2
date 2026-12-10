import { PlazaPile } from '../../group/PlazaPile'
import { draftArt } from '../gift'
import type { BoxArt } from '../gift'
import type { Spot } from '../boxShape'
import type { StepProps } from './types'

// The plaza's tree and the ground under it, where every box in the group lies. neighbors are the group's boxes
// already there, mine among them when editing (mineId); the entry box, made before there is a group, gets an empty
// pile.
export function PlaceStep({
  draft,
  edit,
  neighbors,
  mineId,
}: StepProps & { neighbors: readonly (BoxArt & { id: string; spot: Spot | null })[]; mineId?: string }) {
  return (
    <>
      <div className="rounded-2xl bg-plaza-snow px-[8%] pt-4 pb-2">
        <PlazaPile
          boxes={neighbors}
          mine={{ id: mineId, art: draftArt(draft), spot: draft.spot, onMove: (spot) => edit({ spot }) }}
        />
      </div>
      <p className="text-sm text-subtle">광장 가운데 트리 둘레에 놓여요. 끌어서 놓거나 방향키로 옮겨요.</p>
      {draft.spot && (
        <button type="button" onClick={() => edit({ spot: null })} className="self-start btn px-3 py-2 text-sm">
          자리를 정하지 않고 알아서 놓기
        </button>
      )}
    </>
  )
}
