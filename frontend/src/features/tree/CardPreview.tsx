import type { ReactNode } from 'react'
import { motif, sticker as stickerArt } from '../../design/art'
import { Art } from '../../design/Svg'
import { cardImageUrl } from './api'
import { cardTemplate } from './card'
import type { CardSticker } from './stickers'

export function StickerMarks({ stickers }: { stickers: readonly CardSticker[] }) {
  return stickers.map((s, i) => (
    <div key={i} className="cstk" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}>
      <Art html={stickerArt(s.id)} />
    </div>
  ))
}

type FrontProps = { template: string; drawingPath?: string | null; stickers?: readonly CardSticker[] }

// The front of a card at any size: the drawing when there is one, the template's art when not, stickers on top.
export function CardArt({ template, drawingPath, stickers = [] }: FrontProps) {
  const { id, accent } = cardTemplate(template)
  return (
    <div className="cardart">
      {drawingPath ? <img src={cardImageUrl(drawingPath)} alt="" /> : <Art html={motif(id, accent, 4)} />}
      <StickerMarks stickers={stickers} />
    </div>
  )
}

type BackProps = { letter: string; from?: string; flipped: boolean; onFlip?: () => void }

// The flipping card. onFlip makes the card itself the flip button.
export function CardFace({ front, letter, from, flipped, onFlip }: { front: ReactNode } & BackProps) {
  const button = onFlip && {
    role: 'button',
    tabIndex: 0,
    'aria-label': '카드 뒤집기',
    onClick: onFlip,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      onFlip()
    },
  }
  return (
    <div className={`cardface${flipped ? ' flip' : ''}`} style={onFlip ? undefined : { cursor: 'default' }} {...button}>
      <div className="in">
        <div className="f" aria-hidden={flipped}>
          {front}
        </div>
        <div className="b paper" aria-hidden={!flipped}>
          <div className="to">Merry Christmas</div>
          <p className="lines" style={letter.trim() ? undefined : { opacity: 0.45 }}>
            {letter.trim() || '아직 편지를 쓰지 않았어요'}
          </p>
          {from && <div className="from">from. {from}</div>}
        </div>
      </div>
    </div>
  )
}

export function CardPreview({ template, drawingPath, stickers, ...back }: FrontProps & BackProps) {
  return <CardFace front={<CardArt template={template} drawingPath={drawingPath} stickers={stickers} />} {...back} />
}
