import { useState } from 'react'
import { inviteUrl } from './group'

declare global {
  interface Window {
    // The app does not load the Kakao JS SDK yet, so the 카카오톡 button stays hidden until it does.
    Kakao?: { isInitialized(): boolean; Share: { sendScrap(settings: { requestUrl: string }): void } }
  }
}

type CopyNote = 'copied' | 'copy_failed' | null

// Opens as a modal as soon as it mounts; any way of closing it (나중에 할게요, Esc, backdrop) calls onClose.
export function InviteSheet({
  code,
  groupName,
  title,
  onClose,
}: {
  code: string
  groupName: string
  title: string
  onClose(): void
}) {
  const url = inviteUrl(location.origin, code)
  const [note, setNote] = useState<CopyNote>(null)
  const kakao = window.Kakao?.isInitialized() ? window.Kakao.Share : null

  function copy() {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(url))
      .then(
        () => setNote('copied'),
        () => setNote('copy_failed'),
      )
  }

  function shareMore() {
    if (!navigator.share) return copy()
    // Closing the system share sheet rejects with AbortError, which needs no fallback.
    // NotAllowedError means the tap's activation is gone, so a clipboard write now would fail too.
    navigator.share({ title: groupName, url }).catch((e: unknown) => {
      const name = e instanceof DOMException ? e.name : ''
      if (name === 'NotAllowedError') setNote('copy_failed')
      else if (name !== 'AbortError') copy()
    })
  }

  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-label="초대 링크 공유"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-[480px] rounded-t-2xl p-0 backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4 px-4 pt-6 pb-8">
        <div className="text-center">
          <p className="text-lg font-semibold">{title}</p>
          <p className="mt-1 text-sm text-gray-600">초대 링크를 공유해서 친구들을 불러요</p>
        </div>
        <div className="flex gap-2">
          <input
            readOnly
            value={url}
            aria-label="초대 링크"
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border bg-gray-50 px-3 py-2 text-sm"
          />
          <button type="button" onClick={copy} className="shrink-0 rounded-lg border px-3 text-sm">
            복사
          </button>
        </div>
        {note && (
          <p role="status" className="text-center text-sm text-gray-600">
            {note === 'copied' ? '링크를 복사했어요' : '복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요'}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={copy} className="flex-1 rounded-lg border py-3 text-sm">
            링크 복사
          </button>
          {kakao && (
            <button
              type="button"
              onClick={() => kakao.sendScrap({ requestUrl: url })}
              className="flex-1 rounded-lg bg-[#FEE500] py-3 text-sm text-black/85"
            >
              카카오톡
            </button>
          )}
          <button type="button" onClick={shareMore} className="flex-1 rounded-lg border py-3 text-sm">
            더보기
          </button>
        </div>
        <form method="dialog">
          <button type="submit" className="w-full py-2 text-sm text-gray-500 underline">
            나중에 할게요
          </button>
        </form>
      </div>
    </dialog>
  )
}
