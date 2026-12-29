import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useScreenData } from '../../lib/screenData'
import { ROOM } from '../group/village'
import { CARDS_PAGE, fetchHouseCards, houseCardsKey, loadMoreCards, type CardPlace, type HouseCards, type TreeCard } from './api'
import { CardArt } from './CardPreview'
import { cardHref, useVisit } from './cardPlace'
import { CardTile } from './CardTile'
import { HUNG_CARD, hungFor, TREE_PLACES } from './houseTree'
import { useMyLikes } from './useMyLikes'

// Apart from the house's own data, so the room and its boxes show even when the cards fail to load.
// HousePage asks for them along with the house, so an answer that just came is not asked for again.
export const useHouseCards = (place: CardPlace, me: string) =>
  useScreenData<HouseCards>(houseCardsKey(place), () => fetchHouseCards(place, me), null, 10_000)

// The cards on the tree of the room picture, each a way to open it. Only the newest page takes part, so scrolling the
// list below does not change the tree.
export function HungCards({ cards }: { cards: TreeCard[] }) {
  const visit = useVisit()
  const ids = cards.map((c) => c.id)
  const hung = hungFor(visit, ids.slice(0, CARDS_PAGE))
  return hung.map((id, i) => {
    const index = cards.findIndex((c) => c.id === id)
    if (index < 0) return null
    const card = cards[index]
    const { x, y, tilt } = TREE_PLACES[i]
    return (
      <Link
        key={card.id}
        to={cardHref(card.id, true)}
        state={{ deck: { ids, index }, visit }}
        className="hungcard"
        aria-label={`${card.author.nickname}의 카드`}
        style={{
          left: `${((x - HUNG_CARD.w / 2) / ROOM.w) * 100}%`,
          top: `${(y / ROOM.h) * 100}%`,
          width: `${(HUNG_CARD.w / ROOM.w) * 100}%`,
          rotate: `${tilt}deg`,
        }}
      >
        <CardArt template={card.template} drawingPath={card.drawingPath} stickers={card.stickers} />
      </Link>
    )
  })
}

// Loads the next page as it scrolls into view, or when pressed, which is also how a failed one is tried again.
function MoreCards({ place }: { place: CardPlace }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'failed'>('idle')
  const button = useRef<HTMLButtonElement>(null)
  function more() {
    setStatus('loading')
    loadMoreCards(place).then(
      () => setStatus('idle'),
      (e) => {
        console.error('more cards failed', e)
        setStatus('failed')
      },
    )
  }
  const onSeen = useEffectEvent(more)
  useEffect(() => {
    const el = button.current!
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && onSeen(), { root: el.closest('.gh-sheet-body'), rootMargin: '400px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return (
    <button ref={button} type="button" className="btn w-full" style={{ marginTop: 12 }} disabled={status === 'loading'} onClick={more}>
      {status === 'loading' ? '불러오는 중…' : status === 'failed' ? '불러오지 못했어요. 다시 시도' : '카드 더 보기'}
    </button>
  )
}

// The cards of the house, including those the tree had no room for.
export function HouseCardList({ load, place, me }: { load: ReturnType<typeof useHouseCards>; place: CardPlace; me: string }) {
  const { state, retry } = load
  const liked = new Set(useMyLikes(me).cardIds)
  const cards = state.status === 'ready' ? (state.data?.cards ?? []) : null
  const ids = cards?.map((c) => c.id) ?? []
  return (
    <>
      {state.status === 'loading' && (
        <p role="status" className="muted m-0 py-6 text-center">
          카드를 불러오는 중이에요
        </p>
      )}
      {state.status === 'error' && (
        <div className="stack justify-items-center py-6">
          <p className="m-0">카드를 불러오지 못했어요</p>
          <button type="button" onClick={retry} className="btn sm">
            다시 시도
          </button>
        </div>
      )}
      {cards?.length === 0 && <p className="muted m-0 py-6 text-center">아직 걸린 카드가 없어요</p>}
      {!!cards?.length && (
        <div className="cardgrid">
          {cards.map((card, i) => (
            <CardTile key={card.id} card={card} deck={{ ids, index: i }} mine={card.userId === me} liked={liked.has(card.id)} />
          ))}
        </div>
      )}
      {state.status === 'ready' && state.data?.next && <MoreCards key={state.data.next.id} place={place} />}
    </>
  )
}
