import type { GiftPhoto } from './gift'

// A photo's square in a list: its preview, a cover while it uploads or a button to try again, and a delete button.
export function PhotoTile({
  photo,
  locked,
  onRetry,
  onRemove,
}: {
  photo: GiftPhoto
  locked: boolean
  onRetry(photo: Extract<GiftPhoto, { status: 'failed' }>): void
  onRemove(): void
}) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-lg bg-field">
      {photo.preview ? (
        <img src={photo.preview} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-sm text-muted">사진</span>
      )}
      {photo.status === 'uploading' && (
        <span role="status" className="absolute inset-0 flex items-center justify-center bg-backdrop text-sm text-primary-foreground">
          올리는 중
        </span>
      )}
      {photo.status === 'failed' && !locked && (
        <button
          type="button"
          onClick={() => onRetry(photo)}
          className="absolute inset-0 flex items-center justify-center bg-backdrop text-sm text-primary-foreground"
        >
          다시 올리기
        </button>
      )}
      {!locked && (
        <button
          type="button"
          aria-label="사진 지우기"
          onClick={onRemove}
          className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-surface text-sm shadow"
        >
          ✕
        </button>
      )}
    </div>
  )
}
