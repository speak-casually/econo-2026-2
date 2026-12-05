import { useState } from 'react'
import { FEATURES } from '../../../config'
import { forgetDrawing } from '../drawings'
import { draftArt, GIFT_PHOTO_MAX, itemCount, type GiftDraft, type GiftPhoto } from '../gift'
import { LetterArt, PhotoArt, RecordArt } from '../GiftItems'
import { GiftTray, type TrayItem } from '../GiftTray'
import { PHOTO_FRAMES, slotFor, type PhotoFrame } from '../layout'
import { LetterSheet } from './LetterSheet'
import { PhotoSheet } from './PhotoSheet'
import { RecordSheet } from './RecordSheet'

type Sheet = { kind: 'letter' } | { kind: 'record' } | { kind: 'photo'; group: string | null } | null

const frameLabel = (frame: PhotoFrame) => PHOTO_FRAMES.find((f) => f.id === frame)?.label ?? '사진'

// Picked photos preview from blob URLs; stored ones from signed URLs, which need no revoking.
const revokePreview = (p: GiftPhoto) => {
  if (p.preview?.startsWith('blob:')) URL.revokeObjectURL(p.preview)
}

// The inside of the box from above: a letter, photos and a record to put in, and to drag into place. Tapping one
// picks it, to change or take out. At least one thing must be in before the lid can close.
export function FillStep({
  draft,
  edit,
  userId,
  allowPhotos,
}: {
  draft: GiftDraft
  edit(next: Partial<GiftDraft>): void
  userId: string
  allowPhotos: boolean
}) {
  const [sheet, setSheet] = useState<Sheet>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const letter = draft.letter.trim()
  const photoCount = draft.photoGroups.reduce((n, g) => n + g.photos.length, 0)

  const items: TrayItem[] = [
    ...(letter
      ? [
          {
            key: 'letter',
            label: '편지',
            at: draft.letterAt,
            node: <LetterArt paper={draft.letterStyle.paper} font={draft.letterStyle.font} text={letter} drawingUrl={draft.letterDrawing?.url} />,
          },
        ]
      : []),
    ...draft.photoGroups.map((g) => ({
      key: g.key,
      label: `${frameLabel(g.frame)} 사진`,
      at: g.at,
      node: <PhotoArt frame={g.frame} urls={g.photos.map((p) => p.preview)} />,
    })),
    ...(draft.music
      ? [
          {
            key: 'record',
            label: `음반 ${draft.record.title || '노래'}`,
            at: draft.record.at,
            node: <RecordArt color={draft.record.color} title={draft.record.title} videoId={draft.music.videoId} />,
          },
        ]
      : []),
  ]

  function move(key: string, x: number, y: number) {
    if (key === 'letter') edit({ letterAt: { ...draft.letterAt, x, y } })
    else if (key === 'record') edit({ record: { ...draft.record, at: { ...draft.record.at, x, y } } })
    else edit({ photoGroups: draft.photoGroups.map((g) => (g.key === key ? { ...g, at: { ...g.at, x, y } } : g)) })
  }

  function takeOut(key: string) {
    if (key === 'letter') {
      forgetDrawing(draft.letterDrawing)
      edit({ letter: '', letterDrawing: null })
    } else if (key === 'record') {
      edit({ music: null })
    } else {
      draft.photoGroups.find((g) => g.key === key)?.photos.forEach(revokePreview)
      edit({ photoGroups: draft.photoGroups.filter((g) => g.key !== key) })
    }
    setSelected(null)
  }

  function change(key: string) {
    setSheet(key === 'letter' ? { kind: 'letter' } : key === 'record' ? { kind: 'record' } : { kind: 'photo', group: key })
  }

  const editing = sheet?.kind === 'photo' ? (draft.photoGroups.find((g) => g.key === sheet.group) ?? null) : null
  const pick = items.find((it) => it.key === selected)

  return (
    <>
      <p className="-mt-2 text-sm text-muted">뚜껑을 연 상자를 위에서 본 모습이에요. 넣은 물품은 끌어서 자리를 옮겨요.</p>
      <GiftTray
        art={draftArt(draft)}
        items={items}
        selected={selected}
        onMove={move}
        onPick={(key) => setSelected((cur) => (cur === key ? null : key))}
      />
      {items.length === 0 && <p className="text-center text-sm text-muted">아직 비어 있어요. 아래에서 물품을 추가해 보세요.</p>}
      {pick && (
        <div className="flex items-center justify-center gap-2" role="group" aria-label={`${pick.label} 다루기`}>
          <button type="button" onClick={() => change(pick.key)} className="min-h-11 rounded-lg border px-4 text-sm">
            고치기
          </button>
          <button type="button" onClick={() => takeOut(pick.key)} className="min-h-11 rounded-lg border px-4 text-sm">
            빼기
          </button>
        </div>
      )}
      <div className={`grid gap-2.5 ${(allowPhotos ? 1 : 0) + (FEATURES.music ? 1 : 0) === 2 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button type="button" onClick={() => setSheet({ kind: 'letter' })} className="h-14 rounded-lg bg-primary-soft font-semibold">
          편지
        </button>
        {allowPhotos && (
          <button
            type="button"
            disabled={photoCount >= GIFT_PHOTO_MAX}
            onClick={() => setSheet({ kind: 'photo', group: null })}
            className="h-14 rounded-lg bg-primary-soft font-semibold disabled:opacity-50"
          >
            사진
          </button>
        )}
        {FEATURES.music && (
          <button type="button" onClick={() => setSheet({ kind: 'record' })} className="h-14 rounded-lg bg-primary-soft font-semibold">
            음반
          </button>
        )}
      </div>
      {allowPhotos && (
        <p className="text-right text-xs text-muted">
          사진 {photoCount}/{GIFT_PHOTO_MAX}
        </p>
      )}

      {sheet?.kind === 'letter' && <LetterSheet draft={draft} edit={edit} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'record' && <RecordSheet draft={draft} edit={edit} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'photo' && (
        <PhotoSheet
          userId={userId}
          initial={editing}
          room={GIFT_PHOTO_MAX - photoCount + (editing?.photos.length ?? 0)}
          onClose={() => setSheet(null)}
          onSave={(frame, photos) => {
            if (editing) {
              editing.photos.filter((p) => !photos.includes(p)).forEach(revokePreview)
              edit({ photoGroups: draft.photoGroups.map((g) => (g === editing ? { ...g, frame, photos } : g)) })
            } else {
              edit({
                photoGroups: [...draft.photoGroups, { key: crypto.randomUUID(), frame, photos, at: slotFor(itemCount(draft)) }],
              })
            }
            setSheet(null)
          }}
        />
      )}
    </>
  )
}
