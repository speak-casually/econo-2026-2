import { useRef, useState, type ChangeEvent } from 'react'
import { resizeImage } from '../../../lib/image'
import { uploadGiftPhoto } from '../api'
import { DRAFT_PROBLEM_MESSAGE, GIFT_PHOTO_EDGE, type GiftPhoto, type PhotoGroup } from '../gift'
import { PhotoArt } from '../GiftItems'
import { GiftSheet } from '../GiftSheet'
import { frameCapacity, PHOTO_FRAMES, type PhotoFrame } from '../layout'
import { PhotoTile } from '../PhotoTile'

type Note = 'over_limit' | 'unreadable' | null

// Picked photos preview from blob URLs; stored ones from signed URLs, which need no revoking.
const revokePreview = (p: GiftPhoto) => {
  if (p.preview?.startsWith('blob:')) URL.revokeObjectURL(p.preview)
}

// One group of photos in a frame: a polaroid or a single shot takes one photo, a photo strip up to four. Photos go
// up as they are picked, and the group joins the box on 상자에 넣기. room is how many photos the box still has
// space for besides the ones already in this group.
export function PhotoSheet({
  userId,
  initial,
  room,
  onSave,
  onClose,
}: {
  userId: string
  initial: PhotoGroup | null
  room: number
  onSave(frame: PhotoFrame, photos: GiftPhoto[]): void
  onClose(): void
}) {
  const [frame, setFrame] = useState<PhotoFrame>(initial?.frame ?? 'pola')
  const [photos, setPhotos] = useState<GiftPhoto[]>(initial?.photos ?? [])
  const [note, setNote] = useState<Note>(null)
  // Slots held by picks still resizing, so a second pick cannot read a stale count and go past the limit.
  const resizing = useRef(0)
  const capacity = Math.min(frameCapacity(frame), room)
  const kept = new Set((initial?.photos ?? []).map((p) => p.key))

  // Applies to a photo still in flight; a photo removed meanwhile stays removed.
  const setPhoto = (key: string, next: (preview: string) => GiftPhoto) =>
    setPhotos((all) => all.map((p) => (p.key === key && p.status !== 'ready' ? next(p.preview) : p)))

  async function upload(key: string, jpeg: Blob) {
    try {
      const path = await uploadGiftPhoto(userId, jpeg)
      setPhoto(key, (preview) => ({ key, status: 'ready', preview, path }))
    } catch (e) {
      console.error('gift photo upload failed', e)
      setPhoto(key, (preview) => ({ key, status: 'failed', preview, jpeg }))
    }
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    const free = Math.max(0, capacity - photos.length - resizing.current)
    setNote(files.length > free ? 'over_limit' : null)
    const taken = files.slice(0, free)
    resizing.current += taken.length
    await Promise.all(
      taken.map(async (file) => {
        let jpeg: Blob
        try {
          jpeg = await resizeImage(file, GIFT_PHOTO_EDGE)
        } catch (err) {
          console.error('gift photo resize failed', err)
          setNote('unreadable')
          return
        } finally {
          resizing.current -= 1
        }
        const key = crypto.randomUUID()
        setPhotos((all) => [...all, { key, status: 'uploading', preview: URL.createObjectURL(jpeg) }])
        await upload(key, jpeg)
      }),
    )
  }

  function changeFrame(next: PhotoFrame) {
    setFrame(next)
    // A frame that holds fewer photos keeps the first ones.
    const fits = Math.min(frameCapacity(next), room)
    setPhotos((all) => {
      all.slice(fits).forEach((p) => !kept.has(p.key) && revokePreview(p))
      return all.slice(0, fits)
    })
    setNote(null)
  }

  function cancel() {
    photos.forEach((p) => !kept.has(p.key) && revokePreview(p))
    onClose()
  }

  const ready = photos.length > 0 && photos.every((p) => p.status === 'ready')

  return (
    <GiftSheet title="사진 넣기" onClose={cancel}>
      <div role="group" aria-label="사진 형태" className="flex flex-wrap gap-2">
        {PHOTO_FRAMES.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={frame === f.id}
            onClick={() => changeFrame(f.id)}
            className={`min-h-11 rounded-lg border px-3 text-sm ${frame === f.id ? 'border-primary bg-primary-soft ring-2 ring-primary-line' : ''}`}
          >
            {f.label} ({f.hint})
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">기프티콘은 &lsquo;그대로&rsquo;로 넣어야 바코드가 잘리지 않아요</p>
      <div className="grid grid-cols-4 gap-2">
        {photos.map((p) => (
          <PhotoTile
            key={p.key}
            photo={p}
            locked={false}
            onRetry={(failed) => {
              setPhoto(failed.key, (preview) => ({ key: failed.key, status: 'uploading', preview }))
              void upload(failed.key, failed.jpeg)
            }}
            onRemove={() => {
              if (!kept.has(p.key)) revokePreview(p)
              setPhotos((all) => all.filter((q) => q.key !== p.key))
              setNote(null)
            }}
          />
        ))}
        {photos.length < capacity && (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border text-center text-xs text-subtle">
            <span aria-hidden className="text-2xl">
              ＋
            </span>
            사진 추가
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple={capacity > 1} onChange={pick} className="sr-only" />
          </label>
        )}
      </div>
      {note && (
        <p role="status" className="text-sm text-danger">
          {note === 'over_limit' ? DRAFT_PROBLEM_MESSAGE.too_many_photos : '사진을 불러오지 못했어요'}
        </p>
      )}
      {photos.length > 0 && (
        <div aria-hidden className="flex justify-center py-3">
          <div className="origin-center scale-[2]">
            <PhotoArt frame={frame} urls={photos.map((p) => p.preview)} />
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={cancel} className="rounded-lg border px-4 py-3">
          취소
        </button>
        <button
          type="button"
          onClick={() => {
            onSave(frame, photos)
          }}
          disabled={!ready}
          className="flex-1 btn-primary"
        >
          상자에 넣기
        </button>
      </div>
    </GiftSheet>
  )
}
