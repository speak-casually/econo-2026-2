import { Link } from 'react-router'
import { useScreenData } from '../../lib/screenData'
import { ROOM } from '../group/village'
import { fetchHouseCards, houseCardsKey, type CardPlace, type HouseCards, type TreeCard } from './api'
import { CardArt } from './CardPreview'
import { cardHref, useVisit } from './cardPlace'
import { CardTile } from './CardTile'
import { HUNG_CARD, hungFor, TREE_PLACES } from './houseTree'
import { useMyLikes } from './useMyLikes'

// Apart from the house's own data, so the room and its boxes show even when the cards fail to load.
// A card open in the sheet may be deleted there, so the list loads again when cardOpen changes.
export const useHouseCards = (place: CardPlace, cardOpen: boolean) =>
  useScreenData<HouseCards>(houseCardsKey(place), () => fetchHouseCards(place), cardOpen)

const deckAt = (cards: TreeCard[], index: number) => ({ ids: cards.map((c) => c.id), index })

// The cards on the tree of the room picture, each a way into the card view.
export function HungCards({ cards, inSheet }: { cards: TreeCard[]; inSheet: boolean }) {
  const visit = useVisit()
  const hung = hungFor(visit, cards.map((c) => c.id))
  return hung.map((id, i) => {
    const index = cards.findIndex((c) => c.id === id)
    if (index < 0) return null
    const card = cards[index]
    const { x, y, tilt } = TREE_PLACES[i]
    return (
      <Link
        key={card.id}
        to={cardHref(card.id, inSheet)}
        state={{ deck: deckAt(cards, index), visit }}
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

// Every card of the house, including those the tree had no room for.
export function HouseCardList({ load, me, inSheet }: { load: ReturnType<typeof useHouseCards>; me: string; inSheet: boolean }) {
  const { state, retry } = load
  const liked = new Set(useMyLikes(me).cardIds)
  const cards = state.status === 'ready' ? (state.data?.cards ?? []) : null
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
            <CardTile key={card.id} card={card} deck={deckAt(cards, i)} mine={card.userId === me} liked={liked.has(card.id)} inSheet={inSheet} />
          ))}
        </div>
      )}
    </>
  )
}
