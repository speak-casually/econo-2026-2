import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../../design/Svg'
import { toast } from '../../design/toast'
import { isBannedWord, NOT_OPEN_MESSAGE, raisedMessage, refusedBeforeOpen } from '../../lib/errors'
import type { ScreenData } from '../../lib/screenData'
import { formatKst } from '../../lib/time'
import { Avatar } from './Avatar'
import { SAVE_FAILURE_MESSAGE } from './card'
import { addComment, COMMENT_MAX, deleteComment, setCommentLike, type Comment } from './commentApi'
import { ReportReasons, useReport } from './Report'

type Props = { id: string; cardId: string; userId: string; load: ScreenData<Comment[]>; retry(): void; notOpen: boolean; closed: boolean }

const failure = (e: unknown, notOpen: boolean): string =>
  isBannedWord(e)
    ? SAVE_FAILURE_MESSAGE.banned
    : raisedMessage(e) === 'rate_limited'
      ? '잠시 후 다시 시도해 주세요'
      : refusedBeforeOpen(e, notOpen)
        ? NOT_OPEN_MESSAGE
        : SAVE_FAILURE_MESSAGE.failed

export function Comments({ id, cardId, userId, load, retry, notOpen, closed }: Props) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  // The keyboard coming up leaves half the screen, and the box may be in the half it covers.
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const view = window.visualViewport
    const show = () => document.activeElement === box.current && box.current?.scrollIntoView({ block: 'center' })
    view?.addEventListener('resize', show)
    return () => view?.removeEventListener('resize', show)
  }, [])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (sending || !draft.trim()) return
    setSending(true)
    try {
      await addComment(cardId, draft)
      setDraft('')
    } catch (e) {
      console.error('comment failed', e)
      toast(failure(e, notOpen))
    } finally {
      setSending(false)
    }
  }

  return (
    <section id={id} className="panel comments" aria-label="댓글">
      <h3>댓글</h3>
      {!closed && (
        <form className="row" onSubmit={send}>
          <input
            ref={box}
            className="input"
            aria-label="댓글 쓰기"
            placeholder="댓글을 남겨 보세요"
            maxLength={COMMENT_MAX}
            enterKeyHint="send"
            autoComplete="off"
            value={draft}
            disabled={notOpen}
            readOnly={sending}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn primary" disabled={notOpen || sending || !draft.trim()}>
            {sending ? '올리는 중' : '올리기'}
          </button>
        </form>
      )}
      {load.status === 'loading' && <p className="muted small m-0">불러오는 중이에요</p>}
      {load.status === 'error' && (
        <p className="muted small m-0">
          댓글을 불러오지 못했어요{' '}
          <button type="button" className="btn sm" onClick={retry}>
            다시 시도
          </button>
        </p>
      )}
      {load.status === 'ready' && !load.data?.length && <p className="muted small m-0">아직 댓글이 없어요</p>}
      {load.status === 'ready' && !!load.data?.length && (
        <ul>
          {load.data.map((c) => (
            <CommentRow key={c.id} cardId={cardId} comment={c} userId={userId} notOpen={notOpen} closed={closed} />
          ))}
        </ul>
      )}
    </section>
  )
}

type RowProps = { cardId: string; comment: Comment; userId: string; notOpen: boolean; closed: boolean }

function CommentRow({ cardId, comment, userId, notOpen, closed }: RowProps) {
  const mine = comment.userId === userId
  const reporting = useReport('comment', comment.id, notOpen)
  const [deleting, setDeleting] = useState<'asking' | 'sending' | null>(null)
  // One like request at a time: a second tap before the answer would race it.
  const liking = useRef(false)

  async function toggleLike() {
    if (liking.current) return
    liking.current = true
    try {
      await setCommentLike(cardId, comment, userId, !comment.liked)
    } catch (e) {
      console.error('comment like failed', e)
      toast(failure(e, notOpen))
    } finally {
      liking.current = false
    }
  }

  async function remove() {
    setDeleting('sending')
    try {
      await deleteComment(cardId, comment)
      toast('댓글을 삭제했어요')
    } catch (e) {
      console.error('comment delete failed', e)
      toast(failure(e, notOpen))
      setDeleting(null)
    }
  }

  return (
    <li>
      <span className="avatar overflow-hidden" aria-hidden="true">
        <Avatar author={comment.author} />
      </span>
      <div className="grow">
        <div className="small">
          <b>{comment.author.nickname}</b> <span className="muted tnum">{formatKst(comment.createdAt)}</span>
          {comment.hidden && <span className="chip warn">숨겨진 댓글</span>}
        </div>
        <p>{comment.body}</p>
        <div className="row">
          <button type="button" className="commentact" aria-pressed={comment.liked} disabled={notOpen || closed} onClick={toggleLike}>
            <Icon name={comment.liked ? 'heartFill' : 'heart'} />
            <span className="sr-only">댓글 좋아요 </span>
            <span className="tnum">{comment.likeCount}</span>
          </button>
          {mine ? (
            <button type="button" className="commentact" disabled={deleting !== null} onClick={() => setDeleting('asking')}>
              삭제
            </button>
          ) : (
            <button type="button" className="commentact" disabled={notOpen || reporting.busy || reporting.picking} onClick={reporting.start}>
              신고
            </button>
          )}
        </div>
        <ReportReasons reporting={reporting} />
        {deleting && (
          <div className="reasons" role="group" aria-label="댓글 삭제">
            <button type="button" className="btn sm danger" disabled={deleting === 'sending'} onClick={remove}>
              삭제하기
            </button>
            <button type="button" className="btn sm" disabled={deleting === 'sending'} onClick={() => setDeleting(null)}>
              취소
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
