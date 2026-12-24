import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { postLoginPath, useAuth, type Profile } from '../auth/auth'
import { Icon } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal, Sheet } from '../design/ui'
import { Avatar } from '../features/tree/Avatar'
import {
  deleteCard,
  fetchCard,
  cardImageUrl,
  deckCards,
  fetchLikers,
  keptCard,
  likeCard,
  report,
  REPORT_REASONS,
  unlikeCard,
  type ReportReason,
  type ReportResult,
  type ReportTarget,
  type TreeCard,
} from '../features/tree/api'
import { CardPreview } from '../features/tree/CardPreview'
import { deckFrom, isDeck, SAVE_FAILURE_MESSAGE, shouldLeaveCardOnEscape, stepDeck, swipeStep, type Deck } from '../features/tree/card'
import { useMyLikes } from '../features/tree/useMyLikes'
import { errorCode, NOT_OPEN_MESSAGE, refusedBeforeOpen } from '../lib/errors'
import { copyText, TOSS, tossShare } from '../lib/toss'
import { useShareUrl } from '../lib/useShareUrl'
import { keptScreens, useCorrected, useScreenData } from '../lib/screenData'
import { fetchAppConfig, formatKst, isBeforeOpen, reactionsClosed } from '../lib/time'

type ViewLoad = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; card: TreeCard }

const FAILED = SAVE_FAILURE_MESSAGE.failed
// Between the card and the ones beside it while swiping; .cardbeside in snow.css uses the same.
const SWIPE_GAP = 16

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')

// The order ‹ › walk rides in history state; a fresh visit or a stale state builds a new one on the first press.
function useCarriedDeck(cardId: string): Deck | null {
  const state: unknown = useLocation().state
  const deck = (state as { deck?: unknown } | null)?.deck
  return isDeck(deck) && deck.ids[deck.index] === cardId ? deck : null
}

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
  // Opened from the tree, a list or ‹ ›, the card is usually here already.
  const [load, setLoad] = useState<ViewLoad>(() => {
    const kept = keptCard(id)
    return kept ? { status: 'ready', card: kept.card } : { status: 'loading' }
  })
  const [attempt, setAttempt] = useState(0)
  const navigate = useNavigate()
  const carried = useCarriedDeck(id)
  const userId = useAuth().session?.user.id
  const step = (deck: Deck, dir: 1 | -1) => {
    const next = stepDeck(deck, dir)
    navigate(`/cards/${next.ids[next.index]}`, { state: { deck: next } })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        !shouldLeaveCardOnEscape(e, {
          dialogOpen: !!document.querySelector('dialog[open]'),
          editableTarget: isEditableTarget(e.target),
        })
      )
        return
      e.preventDefault()
      navigate('/')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  // My own card shows who liked it, so its count is always asked anew.
  const isMine = useEffectEvent((card: TreeCard) => card.userId === userId)

  useEffect(() => {
    const kept = keptCard(id)
    if (kept?.fresh && !isMine(kept.card)) return
    let stale = false
    const into = keptScreens()
    loadCard(id).then(
      (next) => {
        // Kept like a list's cards, so coming back to this card shows it, and my likers, at once.
        if (next.status === 'ready') into.set(`cards:view:${id}`, { data: { cards: [next.card] }, at: Date.now() })
        if (!stale) setLoad(next)
      },
      (e) => {
        console.error('card load failed', e)
        if (stale) return
        if (kept) toast('최신 내용을 불러오지 못했어요')
        else setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [id, attempt])

  // A like tapped here before ‹ › may fail, or turn out to be an old one, after this card was opened again.
  useCorrected((before) => {
    const was = keptCard(id, before)?.card.likeCount
    const now = keptCard(id)?.card.likeCount
    if (was === undefined || now === undefined || was === now || load.status !== 'ready') return
    setLoad({ status: 'ready', card: { ...load.card, likeCount: load.card.likeCount + now - was } })
    setAttempt((n) => n + 1)
  })

  switch (load.status) {
    case 'loading':
      return (
        <p role="status" className="pad muted py-16 text-center">
          카드를 불러오는 중이에요
        </p>
      )
    case 'error':
      return (
        <div className="pad stack justify-items-center py-16">
          <p className="m-0">카드를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="btn sm"
          >
            다시 시도
          </button>
        </div>
      )
    case 'missing':
      return (
        <div className="pad grid min-h-[70%] place-content-center justify-items-center gap-3 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-white/5" style={{ color: 'var(--accent)' }}>
            <Icon name="info" width={22} height={22} />
          </span>
          <div className="hand" style={{ fontSize: 28 }}>
            카드를 찾을 수 없어요
          </div>
          <p className="muted m-0">지워졌거나 숨겨진 카드예요</p>
          <div className="row mt-1.5">
            {/* A card hidden or deleted mid-walk must not end the ‹ › walk. */}
            {carried && (
              <button type="button" onClick={() => step(carried, -1)} aria-label="이전 카드" className="iconbtn">
                <Icon name="left" />
              </button>
            )}
            <Link to="/" className="btn primary" style={{ padding: '0 22px' }}>
              홈으로
            </Link>
            {carried && (
              <button type="button" onClick={() => step(carried, 1)} aria-label="다음 카드" className="iconbtn">
                <Icon name="right" />
              </button>
            )}
          </div>
        </div>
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

// Results show as toasts, which sit above an open sheet too.
function useReport(cardId: string, targetType: ReportTarget, targetId: string, notOpen: boolean) {
  const requireLogin = useLoginGate(cardId)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)

  function start() {
    if (requireLogin()) setPicking(true)
  }

  async function send(reason: ReportReason) {
    setPicking(false)
    setBusy(true)
    try {
      const result = await report(targetType, targetId, reason)
      toast(result === 'missing' ? MISSING_TARGET[targetType] : REPORT_NOTICE[result])
    } catch (e) {
      console.error('report failed', e)
      toast(refusedBeforeOpen(e, notOpen) ? NOT_OPEN_MESSAGE : FAILED)
    } finally {
      setBusy(false)
    }
  }

  return { start, send, cancel: () => setPicking(false), picking, busy }
}

function ReportReasons({ reporting }: { reporting: ReturnType<typeof useReport> }) {
  if (!reporting.picking) return null
  return (
    <div className="reasons" role="group" aria-label="신고 사유">
      {REPORT_REASONS.map(({ id, label }) => (
        <button key={id} type="button" onClick={() => reporting.send(id)} className="btn sm">
          {label}
        </button>
      ))}
      <button type="button" onClick={reporting.cancel} className="btn sm" style={{ background: 'transparent' }}>
        취소
      </button>
    </div>
  )
}

function CardDetail({ card }: { card: TreeCard }) {
  const navigate = useNavigate()
  const { session, profile, loading: authLoading } = useAuth()
  const userId = session?.user.id
  const isAdmin = session?.user.app_metadata.role === 'admin'
  const mine = userId === card.userId
  const requireLogin = useLoginGate(card.id)

  const [flipped, setFlipped] = useState(false)
  const myLikes = useMyLikes(userId)
  // The heart and the count after my tap, which an answer that comes later must not undo.
  const [tappedLike, setTappedLike] = useState<boolean | null>(null)
  const liked = tappedLike ?? myLikes.cardIds.includes(card.id)
  const [tapped, setTapped] = useState<number | null>(null)
  const likeCount = tapped ?? card.likeCount
  const addLike = (step: number) => setTapped((n) => (n ?? card.likeCount) + step)
  // The like the server has, once a tap of mine reached it, and the one my last tap asked for. Taps never wait for the
  // server: the screen follows them at once, and one request at a time brings the server to the last one.
  const serverLiked = useRef<boolean | null>(null)
  const wantLiked = useRef<boolean | null>(null)
  const sendingLike = useRef(false)
  const [likersVersion, setLikersVersion] = useState(0)
  // Unknown until app_config loads; the server still rejects late likes if it never does.
  const [reactDeadline, setReactDeadline] = useState<Date | null>(null)
  const [likesClosed, setLikesClosed] = useState(false)
  // Likes and reports wait for service_open_at. null until app_config loads, so a tap cannot beat the check; false if it
  // fails, as the server refuses early writes anyway.
  const [beforeOpen, setBeforeOpen] = useState<boolean | null>(null)
  const notOpen = beforeOpen !== false
  const [busy, setBusy] = useState(false)
  const cardReport = useReport(card.id, 'card', card.id, notOpen)
  const [overlay, setOverlay] = useState<'author' | 'share' | 'delete' | null>(null)
  const carried = useCarriedDeck(card.id)

  // The cards on either side, ready before ‹ › is pressed or the card is swiped: the deck, when this card came without
  // one, and its neighbours, which a swipe shows coming in beside this card.
  const [beside, setBeside] = useState<{ prev?: TreeCard; next?: TreeCard }>({})
  useEffect(() => {
    let stale = false
    ;(async () => {
      const deck = carried ?? deckFrom((await deckCards()).map((c) => c.id), card.id)
      if (stale || deck.ids.length < 2) return
      const [next, prev] = ([1, -1] as const).map((dir) => {
        const step = stepDeck(deck, dir)
        return keptCard(step.ids[step.index])?.card
      })
      for (const c of [next, prev]) if (c?.drawingPath) new Image().src = cardImageUrl(c.drawingPath)
      setBeside({ prev, next })
    })().catch(() => {})
    return () => {
      stale = true
    }
  }, [carried, card.id])

  const cancelReport = useEffectEvent(cardReport.cancel)
  useEffect(() => {
    if (!cardReport.picking) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return
      e.preventDefault()
      cancelReport()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [cardReport.picking])

  useEffect(() => {
    fetchAppConfig().then(
      (config) => {
        setReactDeadline(config.reactDeadlineAt)
        if (reactionsClosed(new Date(), config.reactDeadlineAt)) setLikesClosed(true)
        setBeforeOpen(isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin))
      },
      (e) => {
        console.error('app config load failed', e)
        setBeforeOpen(false)
      },
    )
  }, [isAdmin])

  function toggleLike() {
    // A page left open past the deadline closes on the next press.
    if (reactDeadline && reactionsClosed(new Date(), reactDeadline)) return setLikesClosed(true)
    const uid = requireLogin()
    if (!uid) return
    serverLiked.current ??= liked
    const next = !liked
    setTappedLike(next)
    addLike(next ? 1 : -1)
    wantLiked.current = next
    if (!sendingLike.current) void sendLike(uid)
  }

  async function sendLike(uid: string) {
    sendingLike.current = true
    while (wantLiked.current !== serverLiked.current) {
      const next = wantLiked.current === true
      try {
        const changed = next ? await likeCard(card.id) : await unlikeCard(card.id, uid)
        // Another tab already did it, so the count we showed already included it.
        if (!changed) addLike(next ? -1 : 1)
        serverLiked.current = next
        setLikersVersion((n) => n + 1)
      } catch (e) {
        console.error('like toggle failed', e)
        // Back to what the server has, undoing every tap since.
        const server = serverLiked.current === true
        if (wantLiked.current !== server) addLike(server ? 1 : -1)
        wantLiked.current = server
        setTappedLike(server)
        toast(refusedBeforeOpen(e, notOpen) ? NOT_OPEN_MESSAGE : FAILED)
      }
    }
    sendingLike.current = false
  }

  // The finger on the card: where it went down, and whether it has turned out to move sideways (the card follows) or
  // up and down (the page scrolls, the card stays). The card is moved through its style, not state, so a drag does not
  // draw the card again on every move.
  const touchStart = useRef<{ x: number; y: number; sideways: boolean | null } | null>(null)
  const swipeCard = useRef<HTMLDivElement>(null)
  const slide = (dx: number, animate: boolean) => {
    const el = swipeCard.current
    if (!el) return
    el.style.transition = animate ? 'transform .18s ease-out' : 'none'
    el.style.transform = dx ? `translateX(${dx}px)` : ''
  }

  async function move(dir: 1 | -1) {
    setBusy(true)
    try {
      const deck = carried ?? deckFrom((await deckCards()).map((c) => c.id), card.id)
      if (deck.ids.length < 2) {
        toast('아직 다른 카드가 없어요')
        return
      }
      const next = stepDeck(deck, dir)
      navigate(`/cards/${next.ids[next.index]}`, { state: { deck: next } })
    } catch (e) {
      console.error('card deck load failed', e)
      toast(FAILED)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setOverlay(null)
    setBusy(true)
    try {
      await deleteCard(card.id)
      toast('카드를 삭제했어요')
      navigate('/', { replace: true })
    } catch (e) {
      console.error('card delete failed', e)
      toast(FAILED)
      setBusy(false)
    }
  }

  return (
    <div className="pad stack deskwide cardview">
      <div className="deskcol">
        <div
          ref={swipeCard}
          className="cardswipe"
          onTouchStart={(e) => {
            const t = e.touches[0]
            touchStart.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, sideways: null } : null
          }}
          onTouchMove={(e) => {
            const from = touchStart.current
            if (!from) return
            const t = e.touches[0]
            const dx = t.clientX - from.x
            const dy = t.clientY - from.y
            if (from.sideways === null && Math.hypot(dx, dy) > 8) from.sideways = Math.abs(dx) > Math.abs(dy)
            if (from.sideways) slide(dx, false)
          }}
          onTouchEnd={(e) => {
            const from = touchStart.current
            touchStart.current = null
            if (!from?.sideways) return
            const t = e.changedTouches[0]
            const dir = swipeStep(t.clientX - from.x, t.clientY - from.y)
            if (!dir || busy) return slide(0, true)
            // The card beside slides into the middle, then becomes the page; back to the middle if there is none.
            slide(-dir * (swipeCard.current!.offsetWidth + SWIPE_GAP), true)
            setTimeout(() => void move(dir).finally(() => slide(0, true)), 180)
          }}
          onTouchCancel={() => {
            touchStart.current = null
            slide(0, true)
          }}
        >
          <CardPreview
            template={card.template}
            drawingPath={card.drawingPath}
            stickers={card.stickers}
            letter={card.letter}
            from={card.author.nickname}
            flipped={flipped}
            onFlip={() => setFlipped((f) => !f)}
          />
          {(['prev', 'next'] as const).map((side) => {
            const c = beside[side]
            return (
              <div key={side} className={`cardbeside ${side}`} aria-hidden inert>
                {c && (
                  <CardPreview template={c.template} drawingPath={c.drawingPath} stickers={c.stickers} letter={c.letter} flipped={false} />
                )}
              </div>
            )
          })}
        </div>
        <div className="row between">
          <button type="button" onClick={() => move(-1)} disabled={busy} aria-label="이전 카드" className="iconbtn">
            <Icon name="left" />
          </button>
          <button type="button" onClick={() => setFlipped((f) => !f)} className="btn sm">
            {flipped ? '앞면 보기' : '뒷면 편지 보기'}
          </button>
          <button type="button" onClick={() => move(1)} disabled={busy} aria-label="다음 카드" className="iconbtn">
            <Icon name="right" />
          </button>
        </div>
        <p className="muted small m-0 text-center">탭하면 뒤집혀 편지가 보이고, 옆으로 밀면 다음 카드예요</p>

      </div>
      <div className="deskcol deskcard">
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            onClick={() => setOverlay('author')}
            className="row grow border-0 bg-transparent p-0 text-left"
            style={{ color: 'inherit' }}
          >
            <span className="avatar overflow-hidden">
              <Avatar author={card.author} />
            </span>
            <span className="grow truncate">
              {card.author.nickname}
              {mine && (
                <>
                  {' '}
                  <span className="chip gold" style={{ height: 20, padding: '0 6px' }}>
                    내 카드
                  </span>
                </>
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleLike}
            aria-pressed={liked}
            disabled={notOpen || likesClosed || authLoading || (!!userId && !myLikes.ready)}
            className="btn sm"
          >
            <Icon name={liked ? 'heartFill' : 'heart'} style={liked ? { color: 'var(--holly)' } : undefined} />
            <span className="sr-only">좋아요 </span>
            <span className="tnum">{likeCount}</span>
            <span className="sr-only">개</span>
          </button>
          {!mine && (
            <button type="button" onClick={cardReport.start} disabled={notOpen || authLoading || cardReport.busy || cardReport.picking} className="btn sm">
              신고
            </button>
          )}
        </div>

        <ReportReasons reporting={cardReport} />

        {beforeOpen && (
          <p role="status" className="muted small" style={{ margin: '-4px 0 0' }}>
            {NOT_OPEN_MESSAGE} · 그때부터 좋아요와 신고를 할 수 있어요
          </p>
        )}

        {likesClosed && (
          <p role="status" className="muted small" style={{ margin: '-4px 0 0' }}>
            좋아요는 마감됐어요{reactDeadline && ` · ${formatKst(reactDeadline)}까지 누를 수 있었어요`}
          </p>
        )}

        {mine && (
          <>
            <div className="row">
              <Link to={`/cards/${card.id}/edit`} className="btn primary w-full">
                수정하기
              </Link>
              <button type="button" onClick={() => setOverlay('share')} className="btn w-full">
                <Icon name="share" />
                공유
              </button>
              <button type="button" onClick={() => setOverlay('delete')} disabled={busy} className="btn danger w-full">
                삭제
              </button>
            </div>
            <Likers cardId={card.id} userId={card.userId} version={likersVersion} me={profile} tapped={tappedLike} />
          </>
        )}

      </div>
      {overlay === 'author' && <AuthorSheet card={card} mine={mine} notOpen={notOpen} onClose={() => setOverlay(null)} />}
      {overlay === 'share' && <ShareSheet cardId={card.id} onClose={() => setOverlay(null)} />}
      {overlay === 'delete' && <DeleteModal onConfirm={remove} onClose={() => setOverlay(null)} />}
    </div>
  )
}

function DeleteModal({ onConfirm, onClose }: { onConfirm(): void; onClose(): void }) {
  const title = useId()
  return (
    <Modal aria-labelledby={title} onClose={onClose}>
      <h2 id={title} className="hand">
        카드를 삭제할까요?
      </h2>
      <p className="muted">삭제하면 좋아요도 사라져요</p>
      <div className="row" style={{ marginTop: 14 }}>
        <form method="dialog" className="w-full">
          <button type="submit" className="btn w-full">
            취소
          </button>
        </form>
        <button
          type="button"
          onClick={onConfirm}
          className="btn primary w-full"
          style={{ background: 'var(--holly)', borderColor: 'var(--holly)', color: '#fff' }}
        >
          삭제
        </button>
      </div>
    </Modal>
  )
}

// The link opens this card directly for whoever receives it.
function ShareSheet({ cardId, onClose }: { cardId: string; onClose(): void }) {
  const title = useId()
  const { url, failed } = useShareUrl(`/cards/${cardId}`)

  function copy() {
    if (!url) return
    Promise.resolve()
      .then(() => copyText(url))
      .then(
        () => toast('카드 링크를 복사했어요'),
        () => toast('복사하지 못했어요. 링크를 길게 눌러 직접 복사해 주세요'),
      )
  }

  function shareMore() {
    if (!url) return
    if (TOSS) return void tossShare(`공개 트리에 건 내 카드예요\n${url}`).catch((e: unknown) => console.error('toss share failed', e))
    if (!navigator.share) return copy()
    // Closing the system share sheet rejects with AbortError, which needs no fallback.
    navigator.share({ title: 'Eveday', text: '공개 트리에 건 내 카드예요', url }).catch((e: unknown) => {
      if (!(e instanceof DOMException && e.name === 'AbortError')) copy()
    })
  }

  return (
    <Sheet aria-labelledby={title} onClose={onClose}>
      <h2 id={title} className="hand">
        내 카드 공유
      </h2>
      <p className="muted small" style={{ marginTop: -6 }}>
        링크를 받은 사람은 이 카드를 바로 열어 봐요
      </p>
      <div className="row" style={{ padding: 12, borderRadius: 14, background: 'var(--well)', border: '1px solid var(--line-strong)' }}>
        <span className="grow small truncate select-all">{url ?? (failed ? '링크를 만들지 못했어요' : '링크를 만드는 중이에요')}</span>
      </div>
      <div className="stack" style={{ marginTop: 12 }}>
        <button type="button" onClick={copy} disabled={!url} className="btn primary w-full">
          <Icon name="copy" />
          링크 복사
        </button>
        <button type="button" onClick={shareMore} disabled={!url} className="btn w-full">
          <Icon name="share" />
          {TOSS ? '친구에게 보내기' : '더보기'}
        </button>
        <form method="dialog">
          <button type="submit" className="btn w-full" style={{ background: 'transparent', borderColor: 'transparent', color: 'var(--muted)' }}>
            닫기
          </button>
        </form>
      </div>
    </Sheet>
  )
}

// Kept per card, so opening my card again shows its likers at once while they are asked anew.
// tapped: my like as my last tap left it, shown here at once (newest first) rather than after the server answers.
type LikersProps = { cardId: string; userId: string; version: number; me: Profile | null; tapped: boolean | null }

function Likers({ cardId, userId, version, me, tapped }: LikersProps) {
  const { state: load } = useScreenData(`likers:${userId}:${cardId}`, () => fetchLikers(cardId), version)
  const fetched = load.status === 'ready' ? (load.data ?? []) : null
  const others = fetched && me && tapped !== null ? fetched.filter((l) => l.userId !== me.id) : fetched
  const likers = others && me && tapped ? [{ userId: me.id, nickname: me.nickname, avatarPath: me.avatarPath }, ...others] : others

  return (
    <section className="panel">
      <h3>좋아요를 누른 사람</h3>
      {load.status === 'loading' && <p className="muted small m-0">불러오는 중이에요</p>}
      {load.status === 'error' && <p className="muted small m-0">목록을 불러오지 못했어요</p>}
      {likers?.length === 0 && <p className="muted small m-0">아직 없어요</p>}
      {likers?.map((liker) => (
        <div key={liker.userId} className="listrow">
          <span className="avatar overflow-hidden">
            <Avatar author={liker} />
          </span>
          <span className="truncate">{liker.nickname}</span>
        </div>
      ))}
    </section>
  )
}

function AuthorSheet({ card, mine, notOpen, onClose }: { card: TreeCard; mine: boolean; notOpen: boolean; onClose(): void }) {
  const profileReport = useReport(card.id, 'profile', card.userId, notOpen)
  const authLoading = useAuth().loading
  return (
    <Sheet aria-label={`${card.author.nickname}의 프로필`} onClose={onClose}>
      <div className="grid justify-items-center gap-2 pt-1.5 text-center">
        <span className="avatar overflow-hidden" style={{ width: 96, height: 96, fontSize: 38 }}>
          <Avatar author={card.author} />
        </span>
        <h2 className="hand" style={{ margin: '4px 0 0' }}>
          {card.author.nickname}
        </h2>
        <div className="muted">공개 트리에 카드 1장을 걸었어요</div>
      </div>
      {!mine && (
        <div style={{ marginTop: 16 }}>
          {profileReport.picking ? (
            <ReportReasons reporting={profileReport} />
          ) : (
            <button type="button" onClick={profileReport.start} disabled={notOpen || authLoading || profileReport.busy} className="btn w-full">
              프로필 신고
            </button>
          )}
        </div>
      )}
      <form method="dialog" style={{ marginTop: 10 }}>
        <button type="submit" className="btn w-full">
          닫기
        </button>
      </form>
    </Sheet>
  )
}
