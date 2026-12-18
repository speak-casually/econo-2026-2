import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { Icon } from '../design/Svg'
import { countVisibleCards, fetchCardsPage, fetchRandomCards, RANDOM_BATCH, type CardsPage, type TreeCard } from '../features/tree/api'
import { CardTile } from '../features/tree/CardTile'
import { supabase } from '../lib/supabase'

type CardSort = 'random' | 'likes' | 'latest'

const PAGE_SIZE = 20

// pageSize null: one random batch with no further pages, reshuffled on demand instead.
const SORTS: Record<CardSort, { label: string; load: (after: string | null) => Promise<CardsPage>; pageSize: number | null }> = {
  random: { label: '무작위', load: async () => ({ cards: await fetchRandomCards(RANDOM_BATCH), after: null }), pageSize: null },
  likes: { label: '좋아요순', load: (after) => fetchCardsPage('likes', after, PAGE_SIZE), pageSize: PAGE_SIZE },
  latest: { label: '최신순', load: (after) => fetchCardsPage('latest', after, PAGE_SIZE), pageSize: PAGE_SIZE },
}

const isSort = (value: string | null): value is CardSort => value !== null && Object.hasOwn(SORTS, value)

type More = 'idle' | 'loading' | 'error' | 'done'

type ListLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; cards: TreeCard[]; after: string | null; more: More }

const moreAfter = (fetched: TreeCard[], pageSize: number | null): More =>
  pageSize !== null && fetched.length === pageSize ? 'idle' : 'done'

// The cards I liked show a filled heart. RLS lets a liker read their own likes.
async function fetchMyLikedCardIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from('card_likes').select('card_id').eq('user_id', userId)
  if (error) throw error
  return new Set(data.map((l) => l.card_id))
}

const NONE_LIKED: Set<string> = new Set()

export function CardListPage() {
  const [params, setParams] = useSearchParams()
  const param = params.get('sort')
  const sort: CardSort = isSort(param) ? param : 'random'
  const [count, setCount] = useState<number | null>(null)
  const userId = useAuth().session?.user.id
  const [likes, setLikes] = useState<{ userId: string; ids: Set<string> } | null>(null)

  useEffect(() => {
    let stale = false
    countVisibleCards().then(
      (n) => !stale && setCount(n),
      (e) => console.error('card count failed', e),
    )
    return () => {
      stale = true
    }
  }, [])

  useEffect(() => {
    if (!userId) return
    let stale = false
    fetchMyLikedCardIds(userId).then(
      (ids) => !stale && setLikes({ userId, ids }),
      (e) => console.error('my likes load failed', e),
    )
    return () => {
      stale = true
    }
  }, [userId])

  return (
    <div className="pad stack deskwide cardlist">
      <div className="seg" role="group" aria-label="정렬">
        {(Object.keys(SORTS) as CardSort[]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={sort === s}
            onClick={() =>
              setParams(
                (p) => {
                  const next = new URLSearchParams(p)
                  if (s === 'random') next.delete('sort')
                  else next.set('sort', s)
                  return next
                },
                { replace: true },
              )
            }
          >
            {SORTS[s].label}
          </button>
        ))}
      </div>
      <CardList key={sort} sort={sort} count={count} userId={userId} liked={likes && likes.userId === userId ? likes.ids : NONE_LIKED} />
    </div>
  )
}

// Keyed by sort, so a tab switch starts from a fresh loading state.
function CardList({ sort, count, userId, liked }: { sort: CardSort; count: number | null; userId: string | undefined; liked: Set<string> }) {
  const { load, pageSize } = SORTS[sort]
  const [list, setList] = useState<ListLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const sentinel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let stale = false
    load(null).then(
      ({ cards, after }) => !stale && setList({ status: 'ready', cards, after, more: moreAfter(cards, pageSize) }),
      (e) => {
        console.error('card list load failed', e)
        if (!stale) setList({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [load, pageSize, attempt])

  const nextAfter = list.status === 'ready' && list.more === 'loading' ? list.after : null

  useEffect(() => {
    if (nextAfter === null) return
    let stale = false
    load(nextAfter).then(
      ({ cards: fetched, after }) => {
        if (stale) return
        setList((l) => {
          if (l.status !== 'ready') return l
          // A card liked past the cursor can come back on a later page; React keys must stay unique.
          const seen = new Set(l.cards.map((c) => c.id))
          const cards = [...l.cards, ...fetched.filter((c) => !seen.has(c.id))]
          return { status: 'ready', cards, after, more: moreAfter(fetched, pageSize) }
        })
      },
      (e) => {
        console.error('card page load failed', e)
        if (!stale) setList((l) => (l.status === 'ready' ? { ...l, more: 'error' } : l))
      },
    )
    return () => {
      stale = true
    }
  }, [load, pageSize, nextAfter])

  const idle = list.status === 'ready' && list.more === 'idle'

  useEffect(() => {
    const el = sentinel.current
    if (!idle || !el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setList((l) => (l.status === 'ready' && l.more === 'idle' ? { ...l, more: 'loading' } : l))
      },
      { rootMargin: '200px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [idle])

  function reload() {
    setList({ status: 'loading' })
    setAttempt((n) => n + 1)
  }

  const deckIds = list.status === 'ready' ? list.cards.map((c) => c.id) : []

  const loadMore = () => setList((l) => (l.status === 'ready' ? { ...l, more: 'loading' } : l))

  return (
    <>
      <div className="row between">
        <span className="muted small tnum">{count !== null && `공개 트리에 걸린 마음 ${count}개`}</span>
        <button type="button" onClick={reload} disabled={pageSize !== null || list.status === 'loading'} className="btn sm">
          <Icon name="shuffle" />
          다시 섞기
        </button>
      </div>
      {list.status === 'loading' && (
        <div className="cardgrid" role="status" aria-label="카드를 불러오는 중이에요">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="mini">
              <div className="skel" style={{ aspectRatio: '3/4' }} />
              <div className="skel" style={{ height: 14, width: '70%' }} />
            </div>
          ))}
        </div>
      )}
      {list.status === 'error' && (
        <div className="stack justify-items-center py-16">
          <p className="m-0">카드를 불러오지 못했어요</p>
          <button type="button" onClick={reload} className="btn sm">
            다시 시도
          </button>
        </div>
      )}
      {list.status === 'ready' && list.cards.length === 0 && <p className="muted py-16 text-center">아직 걸린 카드가 없어요</p>}
      {list.status === 'ready' && list.cards.length > 0 && (
        <>
          <div className="cardgrid">
            {list.cards.map((card, i) => (
              <CardTile key={card.id} card={card} deck={{ ids: deckIds, index: i }} mine={card.userId === userId} liked={liked.has(card.id)} />
            ))}
          </div>
          {list.more === 'idle' && <div ref={sentinel} />}
          {list.more === 'loading' && <p className="muted small m-0 text-center">더 불러오는 중이에요</p>}
          {list.more === 'error' && (
            <div className="stack justify-items-center">
              <p className="small m-0">더 불러오지 못했어요</p>
              <button type="button" onClick={loadMore} className="btn sm">
                다시 시도
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}
