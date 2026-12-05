import { useEffect, useRef, useState, type Ref } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { postLoginPath, useAuth } from '../auth/auth'
import { Avatar } from '../features/tree/Avatar'
import {
  deleteCard,
  fetchCard,
  fetchLikers,
  fetchMyLike,
  fetchRandomCardIds,
  likeCard,
  report,
  REPORT_REASONS,
  unlikeCard,
  type Liker,
  type ReportReason,
  type ReportResult,
  type ReportTarget,
  type TreeCard,
} from '../features/tree/api'
import { CardPreview } from '../features/tree/CardPreview'
import { deckFrom, isDeck, SAVE_FAILURE_MESSAGE, stepDeck, type Deck } from '../features/tree/card'
import { errorCode } from '../lib/errors'
import { fetchAppConfig, reactionsClosed } from '../lib/time'

type ViewLoad = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; card: TreeCard }

const FAILED = SAVE_FAILURE_MESSAGE.failed
const DECK_SIZE = 50
const LIKES_CLOSED = '좋아요는 마감됐어요'

// The order ‹ › walk rides in history state; a fresh visit or a stale state builds a new one on the first press.
function useCarriedDeck(cardId: string): Deck | null {
  const state: unknown = useLocation().state
  const deck = (state as { deck?: unknown } | null)?.deck
  return isDeck(deck) && deck.ids[deck.index] === cardId ? deck : null
}

const ARROW = 'shrink-0 rounded-full border px-3 py-2 text-xl disabled:opacity-50'

async function loadCard(id: string): Promise<ViewLoad> {
  try {
    const card = await fetchCard(id)
    // RLS hides a hidden card from everyone but its author, so it reads as missing.
    return card ? { status: 'ready', card } : { status: 'missing' }
  } catch (e) {
    // A malformed id in the URL is a missing card, not a failed load.
    if (errorCode(e) === '22P02') return { status: 'missing' }
    throw e
  }
}

export function CardViewPage() {
  const { id = '' } = useParams()
  // Remount per card so ‹ › never shows the previous card's like or notice state.
  return <CardView key={id} id={id} />
}

function CardView({ id }: { id: string }) {
  const [load, setLoad] = useState<ViewLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const navigate = useNavigate()
  const carried = useCarriedDeck(id)
  const userId = useAuth().session?.user.id
  const step = (deck: Deck, dir: 1 | -1) => {
    const next = stepDeck(deck, dir)
    navigate(`/cards/${next.ids[next.index]}`, { state: { deck: next } })
  }

  useEffect(() => {
    let stale = false
    loadCard(id).then(
      (next) => !stale && setLoad(next),
      (e) => {
        console.error('card load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [id, attempt])

  switch (load.status) {
    case 'loading':
      return <p className="px-4 py-16 text-center text-gray-500">카드를 불러오는 중이에요</p>
    case 'error':
      return (
        <main className="flex flex-col items-center gap-3 px-4 py-16">
          <p>카드를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="rounded-lg border px-4 py-2"
          >
            다시 시도
          </button>
        </main>
      )
    case 'missing':
      return (
        <main className="flex flex-col items-center gap-4 px-4 py-16">
          <p>카드를 찾을 수 없어요</p>
          <div className="flex items-center gap-2">
            {/* A card hidden or deleted mid-walk must not end the ‹ › walk. */}
            {carried && (
              <button type="button" onClick={() => step(carried, -1)} aria-label="이전 카드" className={ARROW}>
                ‹
              </button>
            )}
            <Link to="/" className="rounded-lg border px-4 py-2">
              홈으로
            </Link>
            {carried && (
              <button type="button" onClick={() => step(carried, 1)} aria-label="다음 카드" className={ARROW}>
                ›
              </button>
            )}
          </div>
        </main>
      )
    case 'ready':
      // Remount per user so signing out elsewhere drops the old user's like.
      return <CardDetail key={userId} card={load.card} />
  }
}

// Sends a signed-out user to log in, and one without a profile to set it up, then back to this card.
function useLoginGate(cardId: string) {
  const navigate = useNavigate()
  const { session, profile, loading } = useAuth()
  return (): string | null => {
    // Unknown yet: a signed-in user must not be sent to /login.
    if (loading) return null
    const back = `/cards/${cardId}`
    if (!session) navigate(`/login?returnTo=${encodeURIComponent(back)}`)
    // likes and reports reference profiles, so they fail without one.
    else if (!profile) navigate(postLoginPath(null, back))
    else return session.user.id
    return null
  }
}

const REPORT_NOTICE: Record<Exclude<ReportResult, 'missing'>, string> = {
  ok: '신고했어요',
  already: '이미 신고했어요',
  rate_limited: '잠시 후 다시 시도해 주세요',
}
const MISSING_TARGET: Record<ReportTarget, string> = { card: '카드를 찾을 수 없어요', profile: '프로필을 찾을 수 없어요' }

// notify lets the caller show report results in its own notice line.
function useReport(cardId: string, targetType: ReportTarget, targetId: string, notify?: (notice: string) => void) {
  const requireLogin = useLoginGate(cardId)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setOwnNotice] = useState<string | null>(null)
  const setNotice = notify ?? setOwnNotice

  function start() {
    if (requireLogin()) setPicking(true)
  }

  async function send(reason: ReportReason) {
    setPicking(false)
    setBusy(true)
    try {
      const result = await report(targetType, targetId, reason)
      setNotice(result === 'missing' ? MISSING_TARGET[targetType] : REPORT_NOTICE[result])
    } catch (e) {
      console.error('report failed', e)
      setNotice(FAILED)
    } finally {
      setBusy(false)
    }
  }

  return { start, send, cancel: () => setPicking(false), picking, busy, notice }
}

function ReportReasons({ reporting }: { reporting: ReturnType<typeof useReport> }) {
  if (!reporting.picking) return null
  return (
    <div role="group" aria-label="신고 사유" className="flex flex-wrap justify-center gap-1">
      {REPORT_REASONS.map(({ id, label }) => (
        <button key={id} type="button" onClick={() => reporting.send(id)} className="rounded-full border px-3 py-1 text-sm">
          {label}
        </button>
      ))}
      <button type="button" onClick={reporting.cancel} className="px-3 py-1 text-sm text-gray-500">
        취소
      </button>
    </div>
  )
}

function CardDetail({ card }: { card: TreeCard }) {
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const userId = session?.user.id
  const mine = userId === card.userId
  const requireLogin = useLoginGate(card.id)

  const [flipped, setFlipped] = useState(false)
  // null until we know whether this user already liked the card.
  const [liked, setLiked] = useState<boolean | null>(null)
  const [likeCount, setLikeCount] = useState(card.likeCount)
  const [likeBusy, setLikeBusy] = useState(false)
  const [likersVersion, setLikersVersion] = useState(0)
  // Unknown until app_config loads; the server still rejects late likes if it never does.
  const [reactDeadline, setReactDeadline] = useState<Date | null>(null)
  const [likesClosed, setLikesClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  // One notice line: the latest like, report, move or delete result wins.
  const cardReport = useReport(card.id, 'card', card.id, setNotice)
  const sheet = useRef<HTMLDialogElement>(null)
  const carried = useCarriedDeck(card.id)

  useEffect(() => {
    fetchAppConfig().then(
      (config) => {
        setReactDeadline(config.reactDeadlineAt)
        if (reactionsClosed(new Date(), config.reactDeadlineAt)) closeLikes()
      },
      (e) => console.error('app config load failed', e),
    )
  }, [])

  useEffect(() => {
    if (!userId) return
    let stale = false
    fetchMyLike(card.id, userId).then(
      (value) => !stale && setLiked(value),
      (e) => {
        console.error('my like load failed', e)
        // Keep the button usable; likeCard reports an existing like, so the count stays right.
        if (!stale) setLiked(false)
      },
    )
    return () => {
      stale = true
    }
  }, [card.id, userId])

  function closeLikes() {
    setLikesClosed(true)
    setNotice(LIKES_CLOSED)
  }

  async function toggleLike() {
    // A page left open past the deadline closes on the next press.
    if (reactDeadline && reactionsClosed(new Date(), reactDeadline)) return closeLikes()
    const uid = requireLogin()
    if (!uid || liked === null) return
    const next = !liked
    const step = next ? 1 : -1
    setLiked(next)
    setLikeCount((n) => n + step)
    setLikeBusy(true)
    try {
      const changed = next ? await likeCard(card.id) : await unlikeCard(card.id, uid)
      // Another tab already did it, so the count we showed already included it.
      if (!changed) setLikeCount((n) => n - step)
      setLikersVersion((n) => n + 1)
    } catch (e) {
      console.error('like toggle failed', e)
      setLiked(!next)
      setLikeCount((n) => n - step)
      setNotice(FAILED)
    } finally {
      setLikeBusy(false)
    }
  }

  async function move(dir: 1 | -1) {
    setBusy(true)
    try {
      const deck = carried ?? deckFrom(await fetchRandomCardIds(DECK_SIZE), card.id)
      if (deck.ids.length < 2) {
        setNotice('아직 다른 카드가 없어요')
        return
      }
      const next = stepDeck(deck, dir)
      navigate(`/cards/${next.ids[next.index]}`, { state: { deck: next } })
    } catch (e) {
      console.error('card deck load failed', e)
      setNotice(FAILED)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('삭제하면 좋아요도 사라져요')) return
    setBusy(true)
    try {
      await deleteCard(card.id)
      navigate('/', { replace: true })
    } catch (e) {
      console.error('card delete failed', e)
      setNotice(FAILED)
      setBusy(false)
    }
  }

  return (
    <main className="flex flex-col gap-4 px-4 pb-8">
      <div className="flex justify-end">
        <Link to="/" aria-label="닫기" className="px-2 text-2xl leading-none">
          ✕
        </Link>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={() => move(-1)} disabled={busy} aria-label="이전 카드" className={ARROW}>
          ‹
        </button>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? '카드 앞면 보기' : '편지 보기'}
          className="min-w-0 flex-1"
        >
          <CardPreview template={card.template} letter={card.letter} flipped={flipped} />
        </button>
        <button type="button" onClick={() => move(1)} disabled={busy} aria-label="다음 카드" className={ARROW}>
          ›
        </button>
      </div>
      <p className="text-center text-sm text-gray-500">탭하면 뒤집혀 편지가 보여요</p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => sheet.current?.showModal()}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="size-8 shrink-0 overflow-hidden rounded-full bg-red-100 text-sm">
            <Avatar author={card.author} />
          </span>
          <span className="truncate font-semibold">{card.author.nickname}</span>
        </button>
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked ?? false}
          aria-label={`좋아요 ${likeCount}개`}
          disabled={likesClosed || authLoading || likeBusy || (!!userId && liked === null)}
          className={`rounded-full border px-3 py-1.5 text-sm disabled:opacity-50 ${liked ? 'border-red-600 text-red-600' : ''}`}
        >
          {liked ? '♥' : '♡'} {likeCount}
        </button>
        {!mine && (
          <button
            type="button"
            onClick={cardReport.start}
            disabled={authLoading || cardReport.busy || cardReport.picking}
            className="px-2 py-1.5 text-sm text-gray-500 disabled:opacity-50"
          >
            신고
          </button>
        )}
      </div>

      <ReportReasons reporting={cardReport} />

      {notice && (
        <p role="status" className="text-center text-sm text-gray-700">
          {notice}
        </p>
      )}

      {mine && (
        <>
          <div className="flex gap-2">
            <Link to={`/cards/${card.id}/edit`} className="flex-1 rounded-lg bg-red-600 py-3 text-center font-semibold text-white">
              수정하기
            </Link>
            <button type="button" onClick={remove} disabled={busy} className="rounded-lg border px-4 py-3 disabled:opacity-50">
              삭제
            </button>
          </div>
          <Likers cardId={card.id} version={likersVersion} />
        </>
      )}

      <AuthorSheet ref={sheet} card={card} mine={mine} />
    </main>
  )
}

type LikersLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; likers: Liker[] }

function Likers({ cardId, version }: { cardId: string; version: number }) {
  const [load, setLoad] = useState<LikersLoad>({ status: 'loading' })

  useEffect(() => {
    let stale = false
    fetchLikers(cardId).then(
      (likers) => !stale && setLoad({ status: 'ready', likers }),
      (e) => {
        console.error('likers load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [cardId, version])

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">좋아요를 누른 사람</h2>
      {load.status === 'loading' && <p className="text-sm text-gray-500">불러오는 중이에요</p>}
      {load.status === 'error' && <p className="text-sm text-gray-500">목록을 불러오지 못했어요</p>}
      {load.status === 'ready' && load.likers.length === 0 && <p className="text-sm text-gray-500">아직 없어요</p>}
      {load.status === 'ready' && load.likers.length > 0 && (
        <ul className="flex flex-col gap-2">
          {load.likers.map((liker) => (
            <li key={liker.userId} className="flex items-center gap-2">
              <span className="size-8 shrink-0 overflow-hidden rounded-full bg-red-100 text-sm">
                <Avatar author={liker} />
              </span>
              <span className="truncate">{liker.nickname}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AuthorSheet({ ref, card, mine }: { ref: Ref<HTMLDialogElement>; card: TreeCard; mine: boolean }) {
  const profileReport = useReport(card.id, 'profile', card.userId)
  const authLoading = useAuth().loading
  return (
    <dialog
      ref={ref}
      aria-label={`${card.author.nickname}의 프로필`}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-[480px] rounded-t-2xl p-0 backdrop:bg-black/40"
    >
      <div className="flex flex-col items-center gap-3 px-4 pt-6 pb-8">
        <span className="size-28 overflow-hidden rounded-full bg-red-100 text-4xl">
          <Avatar author={card.author} />
        </span>
        <p className="text-lg font-semibold">{card.author.nickname}</p>
        <p className="text-sm text-gray-600">공개 트리에 카드 1장을 걸었어요</p>
        <ReportReasons reporting={profileReport} />
        {profileReport.notice && (
          <p role="status" className="text-sm text-gray-700">
            {profileReport.notice}
          </p>
        )}
        <div className="flex gap-2">
          {!mine && (
            <button
              type="button"
              onClick={profileReport.start}
              disabled={authLoading || profileReport.busy || profileReport.picking}
              className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
            >
              프로필 신고
            </button>
          )}
          <form method="dialog">
            <button type="submit" className="rounded-lg border px-4 py-2 text-sm">닫기</button>
          </form>
        </div>
      </div>
    </dialog>
  )
}
