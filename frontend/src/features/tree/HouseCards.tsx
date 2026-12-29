import { Link, useLocation } from 'react-router'
import { useScreenData } from '../../lib/screenData'
import { ROOM } from '../group/village'
import { fetchHouseCards, houseCardsKey, type CardPlace, type HouseCards, type TreeCard } from './api'
import { CardArt } from './CardPreview'
import { CardTile } from './CardTile'
import { HUNG_CARD, hungFor, TREE_PLACES } from './houseTree'
import { useMyLikes } from './useMyLikes'

// Apart from the house's own data, so the room and its boxes show even when the cards fail to load.
export const useHouseCards = (place: CardPlace) =>
  useScreenData<HouseCards>(houseCardsKey(place), () => fetchHouseCards(place))

const deckAt = (cards: TreeCard[], index: number) => ({ ids: cards.map((c) => c.id), index })

// The cards on the tree of the room picture, each a way into the card view.
export function HungCards({ cards }: { cards: TreeCard[] }) {
  const { key } = useLocation()
  const hung = hungFor(key, cards.map((c) => c.id))
  return hung.map((id, i) => {
    const index = cards.findIndex((c) => c.id === id)
    if (index < 0) return null
    const card = cards[index]
    const { x, y, tilt } = TREE_PLACES[i]
    return (
      <Link
        key={card.id}
        to={`/cards/${card.id}`}
        state={{ deck: deckAt(cards, index) }}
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

// On a wide screen the list scrolls on its own, beside the room (snow.css). By visit, as the tree's cards are, so coming
// back from a card finds the same place.
const scrolledTo = new Map<string, number>()

// Every card of the house, including those the tree had no room for.
export function HouseCardList({ title, load, me }: { title: string; load: ReturnType<typeof useHouseCards>; me: string }) {
  const { state, retry } = load
  const { key } = useLocation()
  const liked = new Set(useMyLikes(me).cardIds)
  const cards = state.status === 'ready' ? (state.data?.cards ?? []) : null
  return (
    <section className="stack housecards" aria-labelledby="house-cards-title">
      <div className="row between">
        <h2 id="house-cards-title" className="pen" style={{ fontSize: 26, margin: 0, fontWeight: 'inherit' }}>
          {title}
        </h2>
        {!!cards?.length && <span className="muted tnum">{cards.length}장</span>}
      </div>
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
        <div
          className="cardgrid"
          ref={(el) => {
            if (el) el.scrollTop = scrolledTo.get(key) ?? 0
          }}
          onScroll={(e) => scrolledTo.set(key, e.currentTarget.scrollTop)}
        >
          {cards.map((card, i) => (
            <CardTile key={card.id} card={card} deck={deckAt(cards, i)} mine={card.userId === me} liked={liked.has(card.id)} />
          ))}
        </div>
      )}
    </section>
  )
}
