import { useCallback, useEffect, useState } from 'react'
import { toast } from '../../design/toast'
import { countChars } from '../../lib/text'
import { formatKst } from '../../lib/time'
import { Bubble } from '../../pages/InquiryPage'
import { INQUIRY_MAX, inquiryBody, type InquiryMessage } from '../inquiry/inquiry'
import { adminFailureMessage, closeInquiry, fetchThread, replyInquiry, type InquiryThread } from './admin'

// onChanged: reads the board again, so the list and the tab's count follow an answer.
export function Inquiries({ rows, onChanged }: { rows: InquiryThread[]; onChanged(): void }) {
  const [userId, setUserId] = useState<string | null>(null)
  const open = rows.find((r) => r.userId === userId)
  if (open) return <Thread key={open.userId} thread={open} onBack={() => setUserId(null)} onChanged={onChanged} />
  return (
    <div className="panel">
      <h3>문의</h3>
      {rows.length === 0 && <p className="muted">들어온 문의가 없어요</p>}
      {rows.map((r) => (
        <button key={r.userId} type="button" className="listrow" onClick={() => setUserId(r.userId)}>
          <span className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
            <b>{r.nickname}</b> <span className="muted small tnum">{formatKst(r.lastAt)}</span>
            <span className="muted small" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {r.lastBody}
            </span>
          </span>
          {r.waiting && <span className="chip warn">답장 필요</span>}
        </button>
      ))}
    </div>
  )
}

function Thread({ thread, onBack, onChanged }: { thread: InquiryThread; onBack(): void; onChanged(): void }) {
  const [messages, setMessages] = useState<InquiryMessage[] | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const { userId } = thread

  const load = useCallback(
    () =>
      fetchThread(userId).then(setMessages, (e: unknown) => {
        console.error('inquiry load failed', e)
        toast(adminFailureMessage(e))
      }),
    [userId],
  )
  useEffect(() => {
    void load()
  }, [load])

  // The draft is cleared only once the server has it.
  async function act(run: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await run()
      toast(done)
      setDraft('')
      await load()
      onChanged()
    } catch (e) {
      console.error('inquiry action failed', e)
      toast(adminFailureMessage(e))
    }
    setBusy(false)
  }

  const body = inquiryBody(draft)
  const lastId = messages?.at(-1)?.id
  const waiting = messages?.some((m) => m.sender === 'user' && m.readAt === null)
  return (
    <div className="panel stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>{thread.nickname}</h3>
        <button type="button" className="btn sm" onClick={onBack}>
          목록
        </button>
      </div>
      {messages === null ? (
        <p className="muted" role="status">
          불러오는 중…
        </p>
      ) : (
        <div className="stack" role="log" aria-label={`${thread.nickname}님과의 대화`} style={{ display: 'flex', flexDirection: 'column' }}>
          {messages.map((m) => (
            <Bubble key={m.id} mine={m.sender === 'admin'} from={thread.nickname} body={m.body} note={formatKst(m.createdAt)} />
          ))}
        </div>
      )}
      <textarea
        className="input"
        aria-label="답장 내용"
        placeholder="답장을 입력해 주세요"
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="row between">
        <span className={countChars(draft.trim()) > INQUIRY_MAX ? 'count over' : 'count'}>
          <span className="tnum">{countChars(draft.trim())}</span>/{INQUIRY_MAX}
        </span>
        <div className="row" style={{ gap: 8 }}>
          {waiting && lastId !== undefined && (
            <button type="button" className="btn sm" disabled={busy} onClick={() => act(() => closeInquiry(userId, lastId), '완료로 표시했어요')}>
              답장 없이 완료
            </button>
          )}
          <button
            type="button"
            className="btn primary sm"
            disabled={busy || body === null || lastId === undefined}
            onClick={() => body !== null && lastId !== undefined && act(() => replyInquiry(userId, body, lastId), '답장을 보냈어요')}
          >
            답장 보내기
          </button>
        </div>
      </div>
    </div>
  )
}
