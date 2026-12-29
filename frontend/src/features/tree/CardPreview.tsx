import type { ReactNode } from 'react'
import { OCCASION } from '../../lib/occasion'
import { sticker as stickerArt } from '../../design/art'
import { Art } from '../../design/Svg'
import { cardImageUrl } from './api'
import { cardTemplate } from './card'
import { exportSize, templateArt } from './drawing'
import type { CardSticker } from './stickers'

export function StickerMarks({ stickers }: { stickers: readonly CardSticker[] }) {
  return stickers.map((s, i) => (
    <div key={i} className="cstk" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, rotate: s.r ? `${s.r}deg` : undefined }}>
      <Art html={stickerArt(s.id)} />
    </div>
  ))
}

// A faint paper tooth over a saved picture, whose paper is stored flat at the colour its grain averaged to (see
// baseArt). Faint because it also lies over the strokes and the template's art: the row does not say which paper the
// picture was drawn on. One self-contained image, so a list of cards rasterizes it once per size, not once per card.
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160" preserveAspectRatio="none"><filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .06 0"/></filter><rect width="120" height="160" filter="url(#g)"/></svg>',
)}")`

export function PaperGrain() {
  return <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: GRAIN, backgroundSize: '100% 100%' }} />
}

const { width: PICTURE_W, height: PICTURE_H } = exportSize()

type FrontProps = { template: string; drawingPath?: string | null; stickers?: readonly CardSticker[]; lazy?: boolean }

// The front of a card at any size: the drawing when there is one, the template's art when not, stickers on top.
// lazy: in a list, a picture below the fold waits until it is scrolled near.
export function CardArt({ template, drawingPath, stickers = [], lazy = false }: FrontProps) {
  const { id, accent } = cardTemplate(template)
  return (
    <div className="cardart">
      {drawingPath ? (
        <>
          <img src={cardImageUrl(drawingPath)} alt="" width={PICTURE_W} height={PICTURE_H} loading={lazy ? 'lazy' : undefined} />
          <PaperGrain />
        </>
      ) : (
        <Art html={templateArt(id, accent)} />
      )}
      <StickerMarks stickers={stickers} />
    </div>
  )
}

type BackProps = { letter: string; from?: string; flipped: boolean; onFlip?: () => void }

// The flipping card. onFlip makes a tap on the card flip it. The card is not a button: one named "카드 뒤집기" that
// holds the letter has a name unlike its text (WCAG 2.5.3), so every screen with onFlip also has a 뒤집기 button.
export function CardFace({ front, letter, from, flipped, onFlip }: { front: ReactNode } & BackProps) {
  return (
    <div className={`cardface${flipped ? ' flip' : ''}`} style={onFlip ? undefined : { cursor: 'default' }} onClick={onFlip}>
      <div className="in">
        <div className="f" aria-hidden={flipped}>
          {front}
        </div>
        <div className="b paper" aria-hidden={!flipped}>
          <div className="to">{OCCASION.letterHead}</div>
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
