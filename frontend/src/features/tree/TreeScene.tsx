import { useState } from 'react'
import { Link } from 'react-router'
import treeDesktop from '../../assets/tree-desktop.webp'
import treeMobile from '../../assets/tree-mobile.webp'
import { type TreeCard } from './api'
import { cardTemplate } from './card'
import { CardArt } from './CardPreview'
import { hangCards, ORNAMENT_SCALE, sparkleLevel, TREE_SLOTS, TREE_VIEW, type TreeSlot } from './tree'

const DESKTOP_MEDIA = '(min-width: 960px) and (min-height: 600px)'
const HALO = [
  null,
  { r: 12, opacity: 0.7 },
  { r: 16, opacity: 0.9 },
  { r: 21, opacity: 1 },
] as const

// A hung card in its own units, before ORNAMENT_SCALE: 3:4 like the card, hanging from its string at top + 0. The
// front sits inset in it, so the frame shows around the picture as a border.
const TAG = { w: 12, h: 16, top: 6, inset: 0.7 }

// The fronts of the hung cards, as HTML over the tree's SVG at the same places and tilts. SVG cannot hold the card's
// HTML front reliably (foreignObject under a transform lands in the wrong place on iOS Safari). Taps go through to
// the SVG link under it.
function TreeCardFronts({ hungCards }: { hungCards: (TreeCard | null)[] }) {
  const w = (TAG.w - 2 * TAG.inset) * ORNAMENT_SCALE
  const h = (TAG.h - 2 * TAG.inset) * ORNAMENT_SCALE
  const above = (TAG.top - TAG.inset) * ORNAMENT_SCALE
  return (
    <div className="treecards" aria-hidden="true">
      {hungCards.map((card, i) => {
        if (!card) return null
        const slot = TREE_SLOTS[i]
        return (
          <div
            key={card.id}
            className="treecard"
            style={{
              left: `${((slot.x - w / 2) / TREE_VIEW.w) * 100}%`,
              top: `${((slot.y - above) / TREE_VIEW.h) * 100}%`,
              width: `${(w / TREE_VIEW.w) * 100}%`,
              height: `${(h / TREE_VIEW.h) * 100}%`,
              transformOrigin: `50% ${(above / h) * 100}%`,
              rotate: `${slot.rot.toFixed(1)}deg`,
            }}
          >
            <CardArt template={card.template} drawingPath={card.drawingPath} stickers={card.stickers} />
          </div>
        )
      })}
    </div>
  )
}

type Spark = { key: string; x: number; y: number; delay: string; small: boolean }

function sparksFor(hungCards: (TreeCard | null)[] | null): Spark[] {
  if (!hungCards) return []
  const out: Spark[] = []
  hungCards.forEach((card, index) => {
    if (!card) return
    const sparkle = sparkleLevel(card.likeCount)
    if (sparkle < 2) return
    const slot = TREE_SLOTS[index]
    out.push({ key: `${card.id}-a`, x: slot.x + 9 * ORNAMENT_SCALE, y: slot.y - 9.8 * ORNAMENT_SCALE, delay: `${(index % 5) * 0.4}s`, small: false })
    if (sparkle === 3) {
      out.push({ key: `${card.id}-b`, x: slot.x - 11 * ORNAMENT_SCALE, y: slot.y - 0.6 * ORNAMENT_SCALE, delay: `${(index % 3) * 0.7 + 0.3}s`, small: true })
    }
  })
  return out
}

function Ornament({
  card,
  slot,
  index,
  mine,
  onPoint,
}: {
  card: TreeCard
  slot: TreeSlot
  index: number
  mine: boolean
  onPoint: (index: number | null) => void
}) {
  const sparkle = sparkleLevel(card.likeCount)
  const halo = HALO[sparkle]
  return (
    <Link
      to={`/cards/${card.id}`}
      className="slot"
      data-sparkle={sparkle}
      onMouseEnter={() => onPoint(index)}
      onMouseLeave={() => onPoint(null)}
      onFocus={() => onPoint(index)}
      onBlur={() => onPoint(null)}
      aria-label={`${card.author.nickname}의 카드, 좋아요 ${card.likeCount}${mine ? ', 내 카드' : ''}`}
    >
      <g transform={`translate(${slot.x.toFixed(1)} ${slot.y.toFixed(1)}) scale(${ORNAMENT_SCALE})`}>
        {halo && <circle className="halo" cy={TAG.h / 2 - TAG.top} r={halo.r} fill="url(#glow)" opacity={halo.opacity} />}
        <path d="M0 -12V-6" stroke="#d8c49a" strokeWidth="1" />
        <g transform={`rotate(${slot.rot.toFixed(1)})`}>
          {/* The card's frame. Its front is drawn over it from <TreeCardFronts>, as HTML. */}
          <rect
            className="tag"
            x={-TAG.w / 2}
            y={-TAG.top}
            width={TAG.w}
            height={TAG.h}
            rx="1.2"
            fill={cardTemplate(card.template).accent}
            stroke={mine ? '#f2c46d' : 'rgb(0 0 0 / .35)'}
            strokeWidth={mine ? 1.2 : 0.6}
          />
        </g>
      </g>
    </Link>
  )
}

const EMPTY_SLOT = <circle className="ring" r="7" fill="none" stroke="#eef3f8" strokeOpacity=".28" strokeDasharray="2 3" />

// cards null: the tree alone, while the cards load or when they failed to.
// onEmpty: called when an empty slot is tapped; null leaves the empty slots as decoration.
export function TreeScene({
  cards,
  count,
  myCardId,
  onEmpty,
}: {
  cards: TreeCard[] | null
  count: number | null
  myCardId: string | null
  onEmpty: (() => void) | null
}) {
  const hung = cards?.length ?? 0
  const hungCards = cards && hangCards(cards)
  const sparks = sparksFor(hungCards)
  const [pointed, setPointed] = useState<number | null>(null)
  const pointedCard = pointed === null ? null : hungCards?.[pointed]
  const label = !cards ? '공개 트리' : hung === 0 ? '공개 트리, 아직 걸린 카드 없음' : `공개 트리, ${TREE_SLOTS.length}칸 중 ${hung}칸에 카드${count !== null && count > hung ? `, 전체 ${count}장` : ''}`
  return (
    <div className="treesvg">
      <picture className="treeart" aria-hidden="true">
        <source media={DESKTOP_MEDIA} srcSet={treeDesktop} />
        <img src={treeMobile} width={TREE_VIEW.w} height={TREE_VIEW.h} alt="" decoding="async" fetchPriority="high" />
      </picture>
      <svg className="treeoverlay" viewBox={`0 0 ${TREE_VIEW.w} ${TREE_VIEW.h}`} role="group" aria-label={label}>
        {hung > 0 && (
          <g>
            {hungCards!.map((card, i) =>
              card ? (
                <Ornament key={card.id} card={card} slot={TREE_SLOTS[i]} index={i} mine={card.id === myCardId} onPoint={setPointed} />
              ) : onEmpty ? (
                <g
                  key={i}
                  className="slot"
                  role="button"
                  tabIndex={0}
                  aria-label="빈 자리"
                  transform={`translate(${TREE_SLOTS[i].x.toFixed(1)} ${TREE_SLOTS[i].y.toFixed(1)}) scale(${ORNAMENT_SCALE})`}
                  onClick={onEmpty}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    onEmpty()
                  }}
                >
                  {/* The dashed ring alone is too thin a target to tap. */}
                  <circle r="9" fill="transparent" />
                  {EMPTY_SLOT}
                </g>
              ) : (
                <g key={i} transform={`translate(${TREE_SLOTS[i].x.toFixed(1)} ${TREE_SLOTS[i].y.toFixed(1)}) scale(${ORNAMENT_SCALE})`}>
                  {EMPTY_SLOT}
                </g>
              ),
            )}
          </g>
        )}
        {/* Whose card the pointer is on, over every ornament. The link's aria-label says it to screen readers. */}
        {pointed !== null && pointedCard && (
          <text className="nametip" x={TREE_SLOTS[pointed].x} y={TREE_SLOTS[pointed].y - 15 * ORNAMENT_SCALE} aria-hidden="true">
            {pointedCard.author.nickname}
          </text>
        )}
      </svg>
      {hungCards && hung > 0 && <TreeCardFronts hungCards={hungCards} />}
      {sparks.length > 0 && (
        <div className="treesparks" aria-hidden="true">
          {sparks.map((s) => (
            <span
              key={s.key}
              className={s.small ? 'spark sm' : 'spark'}
              style={{ left: `${(s.x / TREE_VIEW.w) * 100}%`, top: `${(s.y / TREE_VIEW.h) * 100}%`, animationDelay: s.delay }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
