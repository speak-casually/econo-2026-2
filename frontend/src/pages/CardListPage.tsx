import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { picturesIn } from '../app/warmTabs'
import { useAuth } from '../auth/auth'
import {
  CARDS_FRESH_MS,
  fetchCardsPage,
  fetchRandomCards,
  RANDOM_BATCH,
  type TreeCard,
} from '../features/tree/api'
import { mergeBatch } from '../features/tree/card'
import { CardTile } from '../features/tree/CardTile'
import { useMyLikes } from '../features/tree/useMyLikes'
import { useScreenData, warmScreen } from '../lib/screenData'

type CardSort = 'random' | 'likes' | 'latest'

const PAGE_SIZE = 20
// PostgREST answers with at most this many rows (max_rows in backend/supabase/config.jsonc).
const MAX_ROWS = 1000

const SORTS: Record<CardSort, string> = { random: '무작위', likes: '좋아요순', latest: '최신순' }

const isSort = (value: string | null): value is CardSort => value !== null && Object.hasOwn(SORTS, value)

// after: where the next page starts, null when there is none.
type ListData = { cards: TreeCard[]; after: string | null }

async function loadPage(sort: 'likes' | 'latest', from: string | null, size: number): Promise<ListData> {
  const { cards, after } = await fetchCardsPage(sort, from, size)
  return { cards, after: cards.length === size ? after : null }
}

// A list already scrolled down comes back as long as it was, in one request.
const loadList = async (sort: CardSort, shown: ListData | null): Promise<ListData> =>
  sort === 'random'
    ? { cards: mergeBatch(shown?.cards ?? [], await fetchRandomCards(RANDOM_BATCH)), after: null }
    : loadPage(sort, null, Math.min(MAX_ROWS, Math.max(PAGE_SIZE, shown?.cards.length ?? 0)))

const listKey = (sort: CardSort) => `cards:${sort}`

// The 카드 tab opens on the random list.
export const warmCardList = () => warmScreen(listKey('random'), () => loadList('random', null))

export function CardListPage() {
  const [params, setParams] = useSearchParams()
  const param = params.get('sort')
  const sort: CardSort = isSort(param) ? param : 'random'
  const userId = useAuth().session?.user.id
  const { cardIds: liked } = useMyLikes(userId)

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
            {SORTS[s]}
          </button>
        ))}
      </div>
      <CardList key={sort} sort={sort} userId={userId} liked={new Set(liked)} />
    </div>
  )
}

// Keyed by sort, so a tab switch starts from loading, or from what that tab kept.
function CardList({ sort, userId, liked }: { sort: CardSort; userId: string | undefined; liked: Set<string> }) {
  const { state, retry, refreshing, update } = useScreenData<ListData>(listKey(sort), (shown) => loadList(sort, shown), null, CARDS_FRESH_MS)
  const list = state.status === 'ready' ? state.data : null
  const [more, setMore] = useState<'idle' | 'loading' | 'error'>('idle')
  const sentinel = useRef<HTMLDivElement>(null)
  const addPage = useEffectEvent(update)
  const shown = state.status === 'ready'

  // The other orders, loaded once this one shows (so they never slow it), with the pictures they show first: switching
  // to one then shows at once instead of after the server.
  useEffect(() => {
    if (!shown) return
    for (const other of Object.keys(SORTS) as CardSort[])
      if (other !== sort)
        void warmScreen(listKey(other), () => loadList(other, null)).then((data) => {
          for (const url of picturesIn(data)) new Image().src = url
        })
  }, [shown, sort])

  useEffect(() => {
    if (more !== 'loading' || sort === 'random' || !list?.after) return
    let stale = false
    loadPage(sort, list.after, PAGE_SIZE).then(
      (page) => {
        if (stale) return
        // A card liked past the cursor can come back on a later page; React keys must stay unique.
        const seen = new Set(list.cards.map((c) => c.id))
        addPage({ cards: [...list.cards, ...page.cards.filter((c) => !seen.has(c.id))], after: page.after })
        setMore('idle')
      },
      (e) => {
        console.error('card page load failed', e)
        if (!stale) setMore('error')
      },
    )
    return () => {
      stale = true
    }
  }, [sort, more, list])

  const idle = !!list?.after && more === 'idle' && !refreshing

  useEffect(() => {
    const el = sentinel.current
    if (!idle || !el) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setMore('loading'), { rootMargin: '200px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [idle])

  const deckIds = list ? list.cards.map((c) => c.id) : []

  return (
    <>
      {state.status === 'loading' && (
        <div className="cardgrid" role="status" aria-label="카드를 불러오는 중이에요">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="mini">
              <div className="skel" style={{ aspectRatio: '3/4' }} />
              <div className="skel" style={{ height: 14, width: '70%' }} />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <div className="stack justify-items-center py-16">
          <p className="m-0">카드를 불러오지 못했어요</p>
          <button type="button" onClick={retry} className="btn sm">
            다시 시도
          </button>
        </div>
      )}
      {list?.cards.length === 0 && <p className="muted py-16 text-center">아직 걸린 카드가 없어요</p>}
      {!!list?.cards.length && (
        <>
          <div className="cardgrid">
            {list.cards.map((card, i) => (
              <CardTile key={card.id} card={card} deck={{ ids: deckIds, index: i }} mine={card.userId === userId} liked={liked.has(card.id)} />
            ))}
          </div>
          {idle && <div ref={sentinel} />}
          {list.after && more === 'loading' && <p className="muted small m-0 text-center">더 불러오는 중이에요</p>}
          {list.after && more === 'error' && (
            <div className="stack justify-items-center">
              <p className="small m-0">더 불러오지 못했어요</p>
              <button type="button" onClick={() => setMore('loading')} className="btn sm">
                다시 시도
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}
