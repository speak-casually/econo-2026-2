import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Avatar } from '../features/tree/Avatar'
import { CardPreview } from '../features/tree/CardPreview'
import { countVisibleCards, fetchCardsPage, fetchRandomCards, type CardsPage, type TreeCard } from '../features/tree/api'
import { TREE_CARD_LIMIT } from '../features/tree/tree'

type CardSort = 'random' | 'likes' | 'latest'

const PAGE_SIZE = 20

// pageSize null: one random batch with no further pages, reshuffled on demand instead.
const SORTS: Record<CardSort, { label: string; load: (after: string | null) => Promise<CardsPage>; pageSize: number | null }> = {
  random: { label: '무작위', load: async () => ({ cards: await fetchRandomCards(TREE_CARD_LIMIT), after: null }), pageSize: null },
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

export function CardListPage() {
  const [params, setParams] = useSearchParams()
  const param = params.get('sort')
  const sort: CardSort = isSort(param) ? param : 'random'
  const [count, setCount] = useState<number | null>(null)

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

  return (
    <main className="flex flex-col gap-4 px-4 pb-8">
      <div>
        <h1 className="text-xl font-semibold">전체 카드</h1>
        {count !== null && <p className="text-sm text-subtle">공개 트리에 걸린 마음 {count}개</p>}
      </div>
      <div role="tablist" className="grid grid-cols-3 rounded-lg border p-1">
        {(Object.keys(SORTS) as CardSort[]).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={sort === s}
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
            className={`rounded-md py-2 text-sm ${sort === s ? 'bg-accent text-accent-foreground' : ''}`}
          >
            {SORTS[s].label}
          </button>
        ))}
      </div>
      <CardList key={sort} sort={sort} />
    </main>
  )
}

// Keyed by sort, so a tab switch starts from a fresh loading state.
function CardList({ sort }: { sort: CardSort }) {
  const { label, load, pageSize } = SORTS[sort]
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
    <div role="tabpanel" aria-label={label} className="flex flex-col gap-4">
      {list.status === 'loading' && <p className="py-16 text-center text-muted">카드를 불러오는 중이에요</p>}
      {list.status === 'error' && (
        <div className="flex flex-col items-center gap-3 py-16">
          <p>카드를 불러오지 못했어요</p>
          <button type="button" onClick={reload} className="rounded-lg border px-4 py-2">
            다시 시도
          </button>
        </div>
      )}
      {list.status === 'ready' && list.cards.length === 0 && (
        <p className="py-16 text-center text-subtle">아직 걸린 카드가 없어요</p>
      )}
      {list.status === 'ready' && list.cards.length > 0 && (
        <>
          {pageSize === null && (
            <button type="button" onClick={reload} className="self-end rounded-lg border px-3 py-1.5 text-sm">
              다시 섞기
            </button>
          )}
          <ul className="grid grid-cols-2 gap-3">
            {list.cards.map((card, i) => (
              <li key={card.id}>
                <Link
                  to={`/cards/${card.id}`}
                  state={{ deck: { ids: deckIds, index: i } }}
                  className="flex flex-col gap-1.5"
                >
                  <CardPreview template={card.template} letter={card.letter} flipped={false} />
                  <span className="flex items-center gap-1.5 text-sm">
                    <span className="size-6 shrink-0 overflow-hidden rounded-full bg-avatar text-xs">
                      <Avatar author={card.author} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{card.author.nickname}</span>
                    <span className="shrink-0 text-like">♥ {card.likeCount}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {list.more === 'idle' && <div ref={sentinel} />}
          {list.more === 'loading' && <p className="text-center text-sm text-muted">더 불러오는 중이에요</p>}
          {list.more === 'error' && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-sm">더 불러오지 못했어요</p>
              <button type="button" onClick={loadMore} className="rounded-lg border px-4 py-2">
                다시 시도
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
