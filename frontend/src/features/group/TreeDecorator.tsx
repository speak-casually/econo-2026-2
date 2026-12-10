import { useRef, useState } from 'react'
import { Draggable } from '../gift/Draggable'
import {
  addOrnament,
  nextOrnamentSpot,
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
import { DecorPicture, HouseTree } from './HouseTree'

const SIZE = 240
const ornamentLabel = (id: string) => ORNAMENTS.find((o) => o.id === id)?.label ?? '오너먼트'

// My tree in this group, decorated in place and saved in one go. A palette button hangs the ornament in the middle
// of the tree; a hung one is dragged or moved with the arrow keys, and the chosen one can be taken off. HouseTree
// draws the ornaments, and each gets a clear handle over it. The caller shows it only before open_at.
export function TreeDecorator({ groupId, initial, onSaved }: { groupId: string; initial: TreeDecor; onSaved(t: TreeDecor): void }) {
  const [decor, setDecor] = useState(initial)
  const [chosen, setChosen] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const full = decor.ornaments.length >= ORNAMENT_MAX
  const picked = chosen !== null && chosen < decor.ornaments.length ? chosen : null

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
            // A 44px hit box around a 28px ring; the chosen one sits on top where close ornaments overlap.
            className="group grid size-11 -translate-1/2 place-items-center outline-none"
            style={chosen === i ? { zIndex: 1 } : undefined}
          >
            <span
              className={`size-7 rounded-full group-focus-visible:outline-2 group-focus-visible:outline-primary ${chosen === i ? 'outline-2 outline-primary' : ''}`}
            />
          </Draggable>
        ))}
      </div>

      {/* Always there, so the layout does not jump when an ornament is picked. */}
      <button
        type="button"
        disabled={picked === null}
        onClick={() => {
          if (picked === null) return
          change(removeOrnament(decor, picked))
          setChosen(null)
        }}
        className="min-h-11 rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
      >
        {picked === null ? '빼기' : `${ornamentLabel(decor.ornaments[picked].id)} 빼기`}
      </button>

      <div className="flex flex-wrap justify-center gap-2" aria-label="오너먼트 달기" role="group">
        {ORNAMENTS.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={full}
            onClick={() => {
              change(addOrnament(decor, o.id, nextOrnamentSpot(decor)))
              setChosen(decor.ornaments.length)
            }}
            className="flex min-h-11 items-center gap-1 rounded-full border px-3 py-2 text-sm disabled:opacity-40"
          >
            <DecorPicture kind="ornament" id={o.id} />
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
            className="flex min-h-11 items-center gap-1 rounded-full border px-3 py-2 text-sm aria-pressed:border-primary aria-pressed:font-semibold"
          >
            <DecorPicture kind="star" id={s.id} />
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
