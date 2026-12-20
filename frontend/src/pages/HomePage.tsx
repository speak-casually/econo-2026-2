import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/auth'
import { Icon, Snow } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal } from '../design/ui'
import { closeNudge, fetchNudgeState, isNudgeClosed, nudgeBanner, type NudgeBanner } from '../features/nudge/nudge'
import { countVisibleCards, fetchMyCard, fetchRandomCards, type TreeCard } from '../features/tree/api'
import { TreeScene } from '../features/tree/TreeScene'
import { emptySlotNote, TREE_CARD_LIMIT } from '../features/tree/tree'
import { supabase } from '../lib/supabase'
import { dDayLabel, fetchAppConfig, formatKst, isBeforeOpen, msUntilNextKstDay, type AppConfig } from '../lib/time'

// count is null when only the count query failed; the tree still shows without the chip.
type TreeLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; cards: TreeCard[]; count: number | null }

const SPARKLE_LEGEND = [
  { range: '0~4', style: { background: '#5c6a80' } },
  { range: '5~19', style: { background: '#c9a75f' } },
  { range: '20~49', style: { background: '#f2c46d', boxShadow: '0 0 6px #f2c46d' } },
  { range: '50+', style: { background: '#fff0c0', boxShadow: '0 0 10px 2px #f2c46d' } },
]

export function HomePage() {
  const [tree, setTree] = useState<TreeLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const { config, loadedAt } = useConfig()
  const myCard = useMyCard()

  useEffect(() => {
    let stale = false
    Promise.allSettled([fetchRandomCards(TREE_CARD_LIMIT), countVisibleCards()]).then(([cards, count]) => {
      if (count.status === 'rejected') console.error('card count failed', count.reason)
      if (cards.status === 'rejected') console.error('tree load failed', cards.reason)
      if (stale) return
      setTree(
        cards.status === 'fulfilled'
          ? { status: 'ready', cards: cards.value, count: count.status === 'fulfilled' ? count.value : null }
          : { status: 'error' },
      )
    })
    return () => {
      stale = true
    }
  }, [attempt])

  function retry() {
    setTree({ status: 'loading' })
    setAttempt((n) => n + 1)
  }

  const cards = tree.status === 'ready' ? tree.cards : null
  const count = tree.status === 'ready' ? tree.count : null
  const preOpen = config !== null && isBeforeOpen(config.serviceOpenAt, loadedAt, myCard.isAdmin)
  const [emptySlot, setEmptySlot] = useState(false)
  // Unknown until my card is: the slots stay decoration rather than say something that may be untrue.
  const hangTo = preOpen ? null : hangTarget(myCard)
  // Without app_config the tree deadline is unknown, and the note would promise a card that may not be hung.
  const note = config && hangTo ? emptySlotNote(!!myCard.userId, !!myCard.id, loadedAt >= config.treeDeadlineAt) : null

  return (
    <>
      <section className="treehero">
        <Snow density={1.2} />
        <div className="hud">
          <div className="pen dday tnum">
            {config && formatKst(config.openAt)}
            <small>크리스마스에 마음을 나눠보세요</small>
          </div>
          {count !== null && <Chip count={count} />}
        </div>
        <TreeScene cards={cards} count={count} myCardId={myCard.id} onEmpty={note ? () => setEmptySlot(true) : null} />
        {tree.status === 'loading' && (
          <p role="status" className="sr-only">
            트리를 불러오는 중이에요
          </p>
        )}
        {tree.status === 'error' && (
          <div className="treeempty pen">
            트리를 불러오지 못했어요
            <br />
            <button type="button" onClick={retry} className="btn sm pointer-events-auto mt-2" style={{ fontFamily: 'var(--sans)' }}>
              다시 시도
            </button>
          </div>
        )}
        {cards?.length === 0 && (
          <div className="treeempty pen">
            아직 걸린 카드가 없어요.
            <br />첫 카드를 걸어 보세요
          </div>
        )}
      </section>
      <div className="pad stack homepanel">
        {!!cards?.length && (
          <div className="legend" aria-label="좋아요 수에 따른 카드 밝기">
            {/* A line of its own, so the steps below read as its key. */}
            <span style={{ flexBasis: '100%' }}>좋아요가 많을수록 카드가 빛나요</span>
            {SPARKLE_LEGEND.map(({ range, style }) => (
              <span key={range}>
                <i style={style} />
                {range}
              </span>
            ))}
          </div>
        )}
        {preOpen && (
          <div className="notice">
            <Icon name="info" />
            <span>{formatKst(config.serviceOpenAt)}에 문을 열어요. 그 전에는 트리를 구경만 할 수 있어요</span>
          </div>
        )}
        <Nudge />
        <div className="row">
          <Link to="/cards" className="btn w-full">
            <Icon name="cards" /> 전체 보기
          </Link>
          {preOpen ? (
            <button type="button" disabled className="btn primary w-full">
              {formatKst(config.serviceOpenAt).split(' ')[0]}에 열려요
            </button>
          ) : (
            <HangCardButton myCard={myCard} />
          )}
        </div>
      </div>
      {emptySlot && note && hangTo && (
        <Modal aria-labelledby="empty-slot-title" onClose={() => setEmptySlot(false)}>
          <h2 id="empty-slot-title" className="hand">
            빈 자리
          </h2>
          <p className="muted">{note.text}</p>
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn block" onClick={() => setEmptySlot(false)}>
              닫기
            </button>
            <Link to={hangTo} className="btn primary block">
              {note.action}
            </Link>
          </div>
        </Modal>
      )}
    </>
  )
}

// config is null until app_config loads, and for good if it fails: the home then shows no open time and no pre-open
// notice. ponytail: pre-open is judged once, at load; a home left open across service_open_at needs a reload.
function useConfig(): { config: AppConfig; loadedAt: Date } | { config: null; loadedAt: null } {
  const [loaded, setLoaded] = useState<{ config: AppConfig; loadedAt: Date } | null>(null)
  useEffect(() => {
    fetchAppConfig().then(
      (config) => setLoaded({ config, loadedAt: new Date() }),
      (e) => console.error('app config load failed', e),
    )
  }, [])
  return loaded ?? { config: null, loadedAt: null }
}

// Hidden while loading or when the load fails: it is a reminder, and the home works without it.
function Nudge() {
  const userId = useAuth().profile?.id
  const [shown, setShown] = useState<{ userId: string; banner: NudgeBanner } | null>(null)

  useEffect(() => {
    if (!userId) return
    let stale = false
    fetchNudgeState(userId).then(
      (state) => {
        const now = new Date()
        const banner = nudgeBanner(state, (n) => isNudgeClosed(n, now))
        if (!stale && banner) setShown({ userId, banner })
      },
      (e) => console.error('nudge load failed', e),
    )
    return () => {
      stale = true
    }
  }, [userId])

  const banner = shown && shown.userId === userId ? shown.banner : null
  if (!banner) return null
  return (
    <div role="status" className="notice nudge">
      <Icon name="bell" />
      <Link to={banner.to} className="grow" style={{ textDecoration: 'none', color: 'inherit' }}>
        <b style={{ color: 'var(--ink)' }}>{banner.text}</b>
        {banner.action && (
          <>
            {' · '}
            <span style={{ color: 'var(--accent)' }}>{banner.action}</span>
          </>
        )}
      </Link>
      <button
        type="button"
        aria-label="오늘은 그만 보기"
        title="오늘은 그만 보기"
        onClick={() => {
          closeNudge(banner.nudge, new Date())
          setShown(null)
          toast('오늘은 그만 볼게요')
        }}
        className="iconbtn"
        style={{ width: 30, height: 30 }}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}

function Chip({ count }: { count: number }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), msUntilNextKstDay(now))
    return () => clearTimeout(timer)
  }, [now])
  const dLabel = dDayLabel(now)
  return (
    <span className="chip gold tnum">
      지금까지 걸린 마음 {count}개{dLabel && ` · ${dLabel}`}
    </span>
  )
}

// The server keeps only the first visit, so one call per page load is enough.
let homeVisitMarkedFor: string | null = null

type MyCardLoad = { userId: string } & ({ status: 'error' } | { status: 'ready'; id: string | null })

// My card's id, for the gold ring on the tree and for where "카드 걸기" goes.
function useMyCard() {
  const { session, loading } = useAuth()
  const userId = session?.user.id
  const [myCard, setMyCard] = useState<MyCardLoad | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!userId || homeVisitMarkedFor === userId) return
    homeVisitMarkedFor = userId
    supabase.rpc('mark_home_visit').then(({ error }) => {
      if (!error) return
      homeVisitMarkedFor = null
      console.error('mark_home_visit failed', error)
    })
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let stale = false
    fetchMyCard(userId).then(
      (id) => !stale && setMyCard({ userId, status: 'ready', id }),
      (e) => {
        console.error('my card load failed', e)
        if (!stale) setMyCard({ userId, status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [userId, attempt])

  const known = myCard?.userId === userId ? myCard : null
  return {
    loading,
    userId,
    known,
    id: known?.status === 'ready' ? known.id : null,
    isAdmin: session?.user.app_metadata.role === 'admin',
    retry() {
      setMyCard(null)
      setAttempt((n) => n + 1)
    },
  }
}

// Where "카드 걸기" and an empty slot on the tree lead; null while that is not known yet.
const hangTarget = ({ loading, userId, known }: ReturnType<typeof useMyCard>): string | null =>
  loading ? null
  : !userId ? '/login?returnTo=/cards/new'
  : known?.status !== 'ready' ? null
  : known.id ? `/cards/${known.id}`
  : '/cards/new'

function HangCardButton({ myCard }: { myCard: ReturnType<typeof useMyCard> }) {
  const { known, retry } = myCard
  const className = 'btn primary w-full'

  // Sending a user with an unknown card to /cards/new would let them write a letter the unique user_id then rejects.
  if (known?.status === 'error')
    return (
      <button type="button" onClick={retry} className={`${className} h-auto min-h-11 py-1`}>
        내 카드를 확인하지 못했어요. 다시 시도
      </button>
    )

  const target = hangTarget(myCard)
  if (!target)
    return (
      <button type="button" disabled className={className}>
        확인 중…
      </button>
    )
  return (
    <Link to={target} className={className}>
      카드 걸기
    </Link>
  )
}
