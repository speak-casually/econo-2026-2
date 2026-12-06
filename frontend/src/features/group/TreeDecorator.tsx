import { useRef, useState } from 'react'
import { Draggable } from '../gift/Draggable'
import {
  addOrnament,
  moveOrnament,
  ORNAMENT_MAX,
  ORNAMENTS,
  removeOrnament,
  saveGroupTree,
  setStar,
  STARS,
  TREE_FAILURE_MESSAGE,
  treeFailure,
  type TreeDecor,
} from './houseTree'
import { HouseTree } from './HouseTree'

const SIZE = 240
const ornamentLabel = (id: string) => ORNAMENTS.find((o) => o.id === id)?.label ?? '오너먼트'

// My tree in this group, decorated in place and saved in one go. A palette button hangs the ornament in the middle
// of the tree; a hung one is dragged or moved with the arrow keys, and the chosen one can be taken off. HouseTree
// draws the ornaments, and each gets a clear handle over it. Once locked the tree is only shown.
export function TreeDecorator({
  groupId,
  initial,
  locked,
  onSaved,
}: {
  groupId: string
  initial: TreeDecor
  locked: boolean
  onSaved(t: TreeDecor): void
}) {
  const [decor, setDecor] = useState(initial)
  const [chosen, setChosen] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const full = decor.ornaments.length >= ORNAMENT_MAX

  if (locked)
    return (
      <div className="flex flex-col items-center gap-3">
        <HouseTree decor={decor} size={SIZE} />
        <p className="text-sm text-subtle">개봉 시각이 지나 트리를 더 꾸밀 수 없어요</p>
      </div>
    )

  const change = (next: TreeDecor) => {
    setDecor(next)
    setError(null)
  }

  async function save() {
    setSaving(true)
    try {
      await saveGroupTree(groupId, decor)
      onSaved(decor)
    } catch (e) {
      console.error('tree save failed', e)
      setError(TREE_FAILURE_MESSAGE[treeFailure(e)])
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div ref={area} className="relative" style={{ width: SIZE }}>
        <HouseTree decor={decor} size={SIZE} />
        {decor.ornaments.map((o, i) => (
          <Draggable
            key={i}
            area={area}
            x={o.x}
            y={o.y}
            onMove={(x, y) => {
              setChosen(i)
              change(moveOrnament(decor, i, { x, y }))
            }}
            onTap={() => setChosen(i)}
            label={`${ornamentLabel(o.id)}. 끌거나 방향키로 옮겨요`}
            className={`size-7 -translate-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-primary ${chosen === i ? 'outline-2 outline-primary' : ''}`}
          >
            {null}
          </Draggable>
        ))}
      </div>

      {chosen !== null && chosen < decor.ornaments.length && (
        <button
          type="button"
          onClick={() => {
            change(removeOrnament(decor, chosen))
            setChosen(null)
          }}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          {ornamentLabel(decor.ornaments[chosen].id)} 빼기
        </button>
      )}

      <div className="flex flex-wrap justify-center gap-2" aria-label="오너먼트 달기" role="group">
        {ORNAMENTS.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={full}
            onClick={() => {
              change(addOrnament(decor, o.id, { x: 0.5, y: 0.55 }))
              setChosen(decor.ornaments.length)
            }}
            className="rounded-full border px-3 py-2 text-sm disabled:opacity-40"
          >
            {o.label}
          </button>
        ))}
      </div>
      {full && <p className="text-sm text-subtle">{`오너먼트는 ${ORNAMENT_MAX}개까지 달 수 있어요`}</p>}

      <div className="flex justify-center gap-2" aria-label="별 고르기" role="group">
        {STARS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={decor.star === s.id}
            onClick={() => change(setStar(decor, decor.star === s.id ? null : s.id))}
            className="rounded-full border px-3 py-2 text-sm aria-pressed:border-primary aria-pressed:font-semibold"
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="button" disabled={saving} onClick={save} className="w-full btn-primary disabled:opacity-60">
        저장
      </button>
    </div>
  )
}
