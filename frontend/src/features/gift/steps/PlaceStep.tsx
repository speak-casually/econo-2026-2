import { useWidth } from '../../../lib/useWidth'
import { BIG_TREE } from '../../group/houseTree'
import { HouseTree } from '../../group/HouseTree'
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
  // The tree stands over the pile in the plaza's proportions: 0.65 of the pile's width.
  const [area, width] = useWidth<HTMLDivElement>(300)
  const tree = width * 0.65
  return (
    <>
      <div ref={area} className="flex flex-col items-center rounded-2xl bg-plaza-snow px-[8%] pt-6 pb-2">
        <HouseTree decor={BIG_TREE} size={tree} />
        <div className="w-full" style={{ marginTop: -tree * 0.04 }}>
          <PlazaPile
            boxes={neighbors}
            mine={{ id: mineId, art: draftArt(draft), spot: draft.spot, onMove: (spot) => edit({ spot }) }}
          />
        </div>
      </div>
      <p className="text-sm text-subtle">광장 가운데 트리 아래에 놓여요. 끌어서 놓거나 방향키로 옮겨요.</p>
      {draft.spot && (
        <button type="button" onClick={() => edit({ spot: null })} className="self-start rounded-lg border px-3 py-2 text-sm">
          자리를 정하지 않고 알아서 놓기
        </button>
      )}
    </>
  )
}
