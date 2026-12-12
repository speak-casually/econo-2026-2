import { Link } from 'react-router'
import { Icon } from '../../design/Svg'
import { Avatar } from './Avatar'
import type { TreeCard } from './api'
import type { Deck } from './card'
import { CardArt } from './CardPreview'

// A card in the list grid: its front, the author and the like count. deck is the order ‹ › will walk.
export function CardTile({ card, deck, mine, liked = false }: { card: TreeCard; deck: Deck; mine: boolean; liked?: boolean }) {
  return (
    <Link className="mini" to={`/cards/${card.id}`} state={{ deck }} aria-label={`${card.author.nickname}의 카드, 좋아요 ${card.likeCount}`}>
      <div className="art">
        <CardArt template={card.template} drawingPath={card.drawingPath} stickers={card.stickers} />
      </div>
      <div className="row between" style={{ gap: 6 }}>
        <span className="avatar overflow-hidden" style={{ width: 22, height: 22, fontSize: 10 }}>
          <Avatar author={card.author} />
        </span>
        <span className="small grow truncate">
          {card.author.nickname}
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
          {card.likeCount}
        </span>
      </div>
    </Link>
  )
}
