import { useState } from 'react'
import { Icon } from '../../design/Svg'
import { toast } from '../../design/toast'
import { Sheet } from '../../design/ui'
import { inviteUrl } from './group'

declare global {
  interface Window {
    // The app does not load the Kakao JS SDK yet, so the 카카오톡 button stays hidden until it does.
    Kakao?: { isInitialized(): boolean; Share: { sendScrap(settings: { requestUrl: string }): void } }
  }
}

// Opens as a modal as soon as it mounts; any way of closing it (✕, 나중에 할게요, Esc, backdrop) calls onClose.
export function InviteSheet({
  title,
  code,
  groupName,
  onClose,
}: {
  title: string
  code: string
  groupName: string
  onClose(): void
}) {
  const url = inviteUrl(location.origin, code)
  // A toast is too short for the way out of a failed copy, so that one stays in the sheet.
  const [copyFailed, setCopyFailed] = useState(false)
  const kakao = window.Kakao?.isInitialized() ? window.Kakao.Share : null

  function copy() {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(url))
      .then(
        () => {
          setCopyFailed(false)
          toast('초대 링크를 복사했어요')
        },
        () => setCopyFailed(true),
      )
  }

  function shareMore() {
    if (!navigator.share) return copy()
    // Closing the system share sheet rejects with AbortError, which needs no fallback.
    // NotAllowedError means the tap's activation is gone, so a clipboard write now would fail too.
    navigator.share({ title: groupName, url }).catch((e: unknown) => {
      const name = e instanceof DOMException ? e.name : ''
      if (name === 'NotAllowedError') setCopyFailed(true)
      else if (name !== 'AbortError') copy()
    })
  }

  return (
    <Sheet aria-label="초대 링크 공유" onClose={onClose}>
      <h2 className="hand" style={{ paddingRight: 40 }}>
        {title}
      </h2>
      <p className="muted small" style={{ marginTop: -6 }}>
        초대 링크를 공유해서 친구들을 불러요 · {groupName}
      </p>
      <div className="row" style={{ padding: 12, borderRadius: 14, background: 'rgb(0 0 0 / .25)', border: '1px solid var(--line-strong)' }}>
        <input
          readOnly
          value={url}
          aria-label="초대 링크"
          onFocus={(e) => e.currentTarget.select()}
          className="grow small"
          style={{ background: 'none', border: 0, color: 'inherit', textOverflow: 'ellipsis' }}
        />
        <button type="button" onClick={copy} className="btn sm">
          <Icon name="copy" />
          복사
        </button>
      </div>
      {copyFailed && (
        <p role="status" className="small" style={{ margin: '8px 0 0', color: 'var(--holly)' }}>
          복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요
        </p>
      )}
      <div className="stack" style={{ marginTop: 12 }}>
        <button type="button" onClick={copy} className="btn primary w-full">
          <Icon name="copy" />
          링크 복사
        </button>
        {kakao && (
          <button type="button" onClick={() => kakao.sendScrap({ requestUrl: url })} className="btn kakao w-full">
            카카오톡
          </button>
        )}
        <button type="button" onClick={shareMore} className="btn w-full">
          <Icon name="share" />
          더보기
        </button>
        <form method="dialog">
          <button type="submit" className="btn w-full" style={{ background: 'transparent', borderColor: 'transparent', color: 'var(--muted)' }}>
            나중에 할게요
          </button>
          {/* Last in the DOM, so the dialog still opens with the link focused and selected. */}
          <button type="submit" aria-label="닫기" className="iconbtn" style={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44 }}>
            <Icon name="close" />
          </button>
        </form>
      </div>
    </Sheet>
  )
}
