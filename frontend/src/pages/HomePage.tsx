import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/auth'
import { avatarUrl, countVisibleCards, fetchMyCard, fetchRandomCards, type TreeCard } from '../features/tree/api'
import { sparkleLevel, TREE_SLOTS, type SparkleLevel } from '../features/tree/tree'
import { supabase } from '../lib/supabase'
import { firstChar } from '../lib/text'
import { dDayKst, msUntilNextKstDay } from '../lib/time'

// count is null when only the count query failed; the tree still shows without the chip.
type TreeLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; cards: TreeCard[]; count: number | null }

const SPARKLE_CLASS: Record<SparkleLevel, string> = {
  0: '',
  1: 'ring-2 ring-yellow-200 brightness-110',
  2: 'ring-2 ring-yellow-300 brightness-125 shadow-[0_0_12px_#fde047]',
  3: 'ring-4 ring-yellow-400 brightness-150 shadow-[0_0_20px_#facc15] motion-safe:animate-pulse',
}

export function HomePage() {
  const [tree, setTree] = useState<TreeLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    Promise.allSettled([fetchRandomCards(50), countVisibleCards()]).then(([cards, count]) => {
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
      {tree.status === 'ready' && tree.count !== null && <Chip count={tree.count} />}
      {tree.status === 'loading' && (
        <p className="flex aspect-[3/4] w-full items-center justify-center text-gray-500">트리를 불러오는 중이에요</p>
      )}
      {tree.status === 'error' && (
        <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3">
          <p>트리를 불러오지 못했어요</p>
          <button type="button" onClick={retry} className="rounded-lg border px-4 py-2">
            다시 시도
          </button>
        </div>
      )}
      {tree.status === 'ready' && <Tree cards={tree.cards} />}
      <HangCardButton />
    </main>
  )
}

function Chip({ count }: { count: number }) {
  const [d, setD] = useState(() => dDayKst(new Date()))
  useEffect(() => {
    const timer = setTimeout(() => setD(dDayKst(new Date())), msUntilNextKstDay(new Date()))
    return () => clearTimeout(timer)
  }, [d])
  const dLabel = d > 0 ? `D-${d}` : d === 0 ? 'D-DAY' : null
  return (
    <p className="rounded-full bg-green-800 px-4 py-1.5 text-sm text-white">
      지금까지 걸린 마음 {count}개{dLabel && ` · ${dLabel}`}
    </p>
  )
}

function Tree({ cards }: { cards: TreeCard[] }) {
  if (cards.length === 0)
    return <p className="flex aspect-[3/4] w-full items-center justify-center text-center text-gray-600">아직 걸린 카드가 없어요. 첫 카드를 걸어 보세요</p>
  return (
    <div className="relative aspect-[3/4] w-full">
      <div className="absolute inset-x-0 top-[4%] bottom-[6%] bg-green-700 [clip-path:polygon(50%_0,100%_100%,0_100%)]" />
      {cards.slice(0, TREE_SLOTS.length).map((card, i) => {
        const sparkle = sparkleLevel(card.likeCount)
        return (
        <Link
          key={card.id}
          to={`/cards/${card.id}`}
          aria-label={`${card.author.nickname}의 카드`}
          data-sparkle={sparkle}
          style={{ left: `${TREE_SLOTS[i].x}%`, top: `${TREE_SLOTS[i].y}%` }}
          className={`absolute size-8 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-red-100 ${SPARKLE_CLASS[sparkle]}`}
        >
          <Avatar author={card.author} />
        </Link>
        )
      })}
    </div>
  )
}

function Avatar({ author }: { author: TreeCard['author'] }) {
  const [broken, setBroken] = useState(false)
  if (author.avatarPath && !broken) return (
      <img
        src={avatarUrl(author.avatarPath)}
        alt=""
        width={32}
        height={32}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="size-full object-cover"
      />
    )
  return (
    <span className="flex size-full items-center justify-center text-sm font-semibold text-red-700">
      {firstChar(author.nickname) ?? '🎁'}
    </span>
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

  const className = 'w-full rounded-lg bg-red-600 py-3 text-center font-semibold text-white'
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
      <button type="button" disabled className={`${className} opacity-50`}>
        확인 중…
      </button>
    )
  return (
    <Link to={target} className={className}>
      카드 걸기
    </Link>
  )
}
