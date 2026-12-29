import { Link } from 'react-router'
import { Icon } from '../../design/Svg'
import { Avatar } from './Avatar'
import type { TreeCard } from './api'
import type { Deck } from './card'
import { CardArt } from './CardPreview'
import { cardHref, useVisit } from './cardPlace'

// A card in the list grid: its front, the author and the like and comment counts. deck is the order ‹ › will walk. The link's name
// comes from what it shows plus hidden words, so the name a voice user reads off the tile works (WCAG 2.5.3).
export function CardTile({ card, deck, mine, liked = false }: { card: TreeCard; deck: Deck; mine: boolean; liked?: boolean }) {
  const visit = useVisit()
  return (
    <Link className="mini" to={cardHref(card.id, true)} state={{ deck, visit }}>
      <div className="art">
        <CardArt template={card.template} drawingPath={card.drawingPath} stickers={card.stickers} lazy />
      </div>
      <div className="row between" style={{ gap: 6 }}>
        <span className="avatar overflow-hidden" style={{ width: 22, height: 22, fontSize: 10 }} aria-hidden="true">
          <Avatar author={card.author} />
        </span>
        <span className="small grow truncate">
          {card.author.nickname}
          <span className="sr-only">의 카드</span>
          {mine && (
            <>
              {' '}
              <span className="chip gold" style={{ height: 20, padding: '0 6px' }}>
                나
              </span>
            </>
          )}
        </span>
        <span className="likes tnum">
          <Icon name={liked ? 'heartFill' : 'heart'} />
          <span className="sr-only">, 좋아요 </span>
          {card.likeCount}
        </span>
        <span className="likes tnum">
          <Icon name="chat" />
          <span className="sr-only">, 댓글 </span>
          {card.commentCount}
        </span>
      </div>
    </Link>
  )
}
