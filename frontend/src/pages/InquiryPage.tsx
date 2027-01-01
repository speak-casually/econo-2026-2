import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { StopView } from '../app/pages'
import { toast } from '../design/toast'
import {
  fetchInquiry,
  hasUnreadReply,
  INQUIRY_MAX,
  inquiryBody,
  inquiryFailureMessage,
  markInquiryRead,
  mergeMessages,
  sendInquiry,
  type InquiryMessage,
} from '../features/inquiry/inquiry'
import { formatKst } from '../lib/kst'
import { countChars } from '../lib/text'

const coarsePointer = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

// Supabase Realtime is not used in this app; the screen asks for new rows instead, only while it is visible.
const POLL_MS = 2000

// FE-19: my thread with the operators, newest at the bottom.
export function InquiryPage() {
  // null until the first answer.
  const [messages, setMessages] = useState<InquiryMessage[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState('')
  // The body on its way, shown as my last bubble until the server answers.
  const [sending, setSending] = useState<string | null>(null)

  // The last id a poll brought. Only polls move it: an operator reply written just before my own send has a lower id
  // than my message, and the next poll must still ask for it.
  // ponytail: a reply whose insert commits after a higher id was already polled is missed until the screen opens
  // again; poll a window of recent ids if the dashboard ever holds inserts in long transactions.
  const after = useRef(0)

  useEffect(() => {
    let stopped = false
    let running = false
    let answered = false
    let timer: number | undefined

    async function poll() {
      if (stopped || running || document.hidden) return
      running = true
      clearTimeout(timer)
      try {
        const rows = await fetchInquiry(after.current)
        if (stopped) return
        answered = true
        after.current = rows.at(-1)?.id ?? after.current
        setMessages((shown) => (shown && rows.length === 0 ? shown : mergeMessages(shown ?? [], rows)))
        if (hasUnreadReply(rows)) markInquiryRead().catch((e: unknown) => console.error('mark_inquiry_read failed', e))
      } catch (e) {
        console.error('inquiry poll failed', e)
        // A first load that fails gives the screen a retry button; later ones keep what is shown and ask again.
        if (!answered) {
          setFailed(true)
          return
        }
      } finally {
        running = false
      }
      if (!stopped && !document.hidden) timer = window.setTimeout(poll, POLL_MS)
    }

    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer)
      else void poll()
    }
    document.addEventListener('visibilitychange', onVisibility)
    void poll()
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [attempt])

  // Follows new messages while the log is scrolled to its end; someone reading further up stays where they are. The
  // log also shrinks under a growing message box or an opening keyboard, which must not hide the newest message.
  const log = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  useLayoutEffect(() => {
    const el = log.current
    if (el && atEnd.current) el.scrollTop = el.scrollHeight
  }, [messages, sending])
  const loaded = messages !== null
  useEffect(() => {
    const el = log.current
    if (!el) return
    const follow = new ResizeObserver(() => {
      if (atEnd.current) el.scrollTop = el.scrollHeight
    })
    follow.observe(el)
    return () => follow.disconnect()
  }, [loaded])

  async function send() {
    const body = inquiryBody(draft)
    if (body === null || sending !== null) return
    setSending(body)
    setDraft('')
    atEnd.current = true
    try {
      const sent = await sendInquiry(body)
      setMessages((shown) => mergeMessages(shown ?? [], [sent]))
    } catch (e) {
      console.error('send_inquiry failed', e)
      toast(inquiryFailureMessage(e))
      // Back into the box, ahead of anything typed since, so nothing is lost.
      setDraft((typed) => (typed ? `${body}\n${typed}` : body))
    } finally {
      setSending(null)
    }
  }

  if (messages === null) {
    return failed ? (
      <StopView title="문의 내역을 불러오지 못했어요" icon="info">
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setFailed(false)
            setAttempt((n) => n + 1)
          }}
        >
          다시 시도
        </button>
      </StopView>
    ) : (
      <p className="pad muted" role="status" style={{ textAlign: 'center', paddingBlock: 64 }}>
        불러오는 중이에요
      </p>
    )
  }

  const length = countChars(draft.trim())
  return (
    <div className="chat">
      <div
        className="chatlog"
        ref={log}
        role="log"
        aria-label="문의 대화"
        onScroll={(e) => {
          const el = e.currentTarget
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
        }}
      >
        {messages.length === 0 && sending === null && (
          <p className="muted chatempty">궁금한 점이나 불편한 점을 남겨 주세요. 운영진이 확인 후 답변드려요.</p>
        )}
        {messages.map((m) => (
          <Bubble key={m.id} mine={m.sender === 'user'} body={m.body} note={formatKst(m.createdAt)} />
        ))}
        {sending !== null && <Bubble mine body={sending} note="보내는 중" />}
      </div>
      <form
        className="chatbar"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <textarea
          className="input"
          aria-label="문의 내용"
          placeholder="메시지를 입력해 주세요"
          rows={1}
          enterKeyHint={coarsePointer() ? 'enter' : 'send'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends and Shift+Enter breaks the line. Not while an IME composes: that Enter commits the Hangul,
            // and Safari reports it after compositionend with keyCode 229. Touch keyboards have no Shift+Enter,
            // so there Enter is a newline and the 보내기 button sends, like mobile messengers.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229 || coarsePointer()) return
            e.preventDefault()
            void send()
          }}
        />
        <button type="submit" className="btn primary" disabled={sending !== null || length === 0 || length > INQUIRY_MAX}>
          보내기
        </button>
        <span className={length > INQUIRY_MAX ? 'count over' : 'count'}>
          <span className="tnum">{length}</span>/{INQUIRY_MAX}
        </span>
      </form>
    </div>
  )
}

export function Bubble({ mine, body, note, from = '운영진' }: { mine: boolean; body: string; note: string; from?: string }) {
  return (
    <div className={mine ? 'bubble mine' : 'bubble'}>
      {!mine && <span className="small muted">{from}</span>}
      <p>{body}</p>
      <span className="small muted tnum">{note}</span>
    </div>
  )
}
