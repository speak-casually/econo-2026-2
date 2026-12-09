import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/auth'
import { closeNudge, fetchNudgeState, isNudgeClosed, nudgeBanner, type NudgeBanner } from '../features/nudge/nudge'
import { countVisibleCards, fetchMyCard, fetchRandomCards, type TreeCard } from '../features/tree/api'
import { cardTemplate } from '../features/tree/card'
import { TreeArt } from '../features/tree/TreeArt'
import { sparkleLevel, TREE, TREE_CARD_LIMIT, type SparkleLevel } from '../features/tree/tree'
import { supabase } from '../lib/supabase'
import { dDayLabel, msUntilNextKstDay } from '../lib/time'

// count is null when only the count query failed; the tree still shows without the chip.
type TreeLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; cards: TreeCard[]; count: number | null }

const SPARKLE_CLASS: Record<SparkleLevel, string> = {
  0: '',
  1: 'ring-2 ring-sparkle-1 brightness-110',
  2: 'ring-2 ring-sparkle-2 brightness-125 shadow-sparkle-2',
  3: 'ring-4 ring-sparkle-3 brightness-150 shadow-sparkle-3 motion-safe:animate-pulse',
}

export function HomePage() {
  const [tree, setTree] = useState<TreeLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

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

  return (
    <main className="flex flex-col items-center gap-4 px-4 pb-8">
      <Nudge />
      {tree.status === 'ready' && tree.count !== null && <Chip count={tree.count} />}
      {tree.status === 'loading' && (
        <p className={`flex ${TREE.aspect} w-full items-center justify-center text-muted`}>트리를 불러오는 중이에요</p>
      )}
      {tree.status === 'error' && (
        <div className={`flex ${TREE.aspect} w-full flex-col items-center justify-center gap-3`}>
          <p>트리를 불러오지 못했어요</p>
          <button type="button" onClick={retry} className="btn px-4 py-2">
            다시 시도
          </button>
        </div>
      )}
      {tree.status === 'ready' && <Tree cards={tree.cards} />}
      <HangCardButton />
      <Link to="/cards" className="w-full btn py-3 text-center font-semibold">
        전체 보기
      </Link>
    </main>
  )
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
    <div role="status" className="flex w-full items-center gap-1 rounded-lg bg-notice pl-3 text-sm">
      <Link to={banner.to} className="min-w-0 flex-1 py-3">
        {banner.text}
        {banner.action && (
          <>
            {' · '}
            <span className="font-semibold text-primary">{banner.action}</span>
          </>
        )}
      </Link>
      <button
        type="button"
        aria-label="오늘은 그만 보기"
        onClick={() => {
          closeNudge(banner.nudge, new Date())
          setShown(null)
        }}
        className="size-11 shrink-0 text-muted"
      >
        ✕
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
    <p className="chip">
      지금까지 걸린 마음 {count}개{dLabel && ` · ${dLabel}`}
    </p>
  )
}

// Each card hangs a little askew, the same way every visit.
const SWAY = [-7, 4, -3, 8, -5, 2, 6, -8, 3, -2]

// The front of a hanging card, shrunk to a tag: its picture or emoji.
function TagFace({ template }: { template: string }) {
  const { emoji, image } = cardTemplate(template)
  return image ? <img src={image} alt="" className="size-full object-cover" /> : <span aria-hidden="true">{emoji}</span>
}

export function Tree({ cards }: { cards: TreeCard[] }) {
  if (cards.length === 0)
    return <p className={`flex ${TREE.aspect} w-full items-center justify-center text-center text-subtle`}>아직 걸린 카드가 없어요. 첫 카드를 걸어 보세요</p>
  return (
    <div className={`relative ${TREE.aspect} w-full`}>
      <TreeArt />
      {cards.slice(0, TREE.slots.length).map((card, i) => {
        const sparkle = sparkleLevel(card.likeCount)
        return (
        <Link
          key={card.id}
          to={`/cards/${card.id}`}
          aria-label={`${card.author.nickname}의 카드`}
          data-sparkle={sparkle}
          style={{ left: `${TREE.slots[i].x}%`, top: `${TREE.slots[i].y}%`, rotate: `${SWAY[i % SWAY.length]}deg` }}
          className="absolute flex -translate-x-1/2 origin-top flex-col items-center"
        >
          {/* A gold hook on a branch and the thread the card hangs from. */}
          <span className="size-1.5 rounded-full bg-foil ring-1 ring-ink" />
          <span className="h-2 w-px bg-ink" />
          <span
            className={`flex h-7 w-9 items-center justify-center overflow-hidden rounded-sm border-2 border-ink bg-white text-sm leading-none ${SPARKLE_CLASS[sparkle]}`}
          >
            <TagFace template={card.template} />
          </span>
        </Link>
        )
      })}
    </div>
  )
}

// The server keeps only the first visit, so one call per page load is enough.
let homeVisitMarkedFor: string | null = null

type MyCardLoad = { userId: string } & ({ status: 'error' } | { status: 'ready'; id: string | null })

function HangCardButton() {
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

  const className = 'w-full btn-primary'
  const known = myCard?.userId === userId ? myCard : null

  // Sending a user with an unknown card to /cards/new would let them write a letter the unique user_id then rejects.
  if (known?.status === 'error')
    return (
      <button
        type="button"
        onClick={() => {
          setMyCard(null)
          setAttempt((n) => n + 1)
        }}
        className={className}
      >
        내 카드를 확인하지 못했어요. 다시 시도
      </button>
    )

  const target =
    loading ? null
    : !userId ? '/login?returnTo=/cards/new'
    : !known ? null
    : known.id ? `/cards/${known.id}`
    : '/cards/new'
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
