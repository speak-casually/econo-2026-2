import { useState } from 'react'
import { Link } from 'react-router'
import { forest, gift, treeFine } from '../../design/art'
import { Art } from '../../design/Svg'
import { avatarUrl, type TreeCard } from './api'
import { cardTemplate } from './card'
import { hangCards, sparkleLevel, TREE_SLOTS, TREE_VIEW, type TreeSlot } from './tree'

// Everything on the home tree that does not depend on data: forest, glow, the fir, its star, the snow drift, gifts.
const SCENE = (() => {
  const trees = forest({ seed: 31, W: 390, G: 500, rows: [['far', 9, 150], ['mid', 6, 190]] })
  const main = treeFine({ seed: 1225, cx: 195, top: 66, h: 400, w: 320, tiers: 5, density: 1.35 })
  const star = `<g filter="url(#crayon)" transform="translate(195 70)"><circle r="26" fill="url(#glow)"/><path d="M0 -17l4.6 10 11 1-8.2 7.4 2.4 10.8L0 6.6-9.8 12.2-7.4 1.4-15.6-6l11-1z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1.5" stroke-linejoin="round"/></g>`
  const glow = `<ellipse cx="195" cy="300" rx="190" ry="230" fill="url(#glow)" opacity=".55"/>`
  const gifts = (
    [
      ['#c63428', '#f2c94c', 120, 470, 46],
      ['#1b5e43', '#faf6ee', 248, 474, 40],
      ['#233d5a', '#e6b84c', 278, 480, 34],
      ['#7a2e46', '#f2d0a4', 92, 486, 30],
    ] as const
  )
    .map(([b, r, x, y, s], k) => `<g transform="translate(${x - s / 2} ${y - s * 0.85})">${gift(b, r, s, k + 3).replace('<svg ', '<svg overflow="visible" ')}</g>`)
    .join('')
  const drift = `<path d="M0 492Q60 470 130 486T260 480T390 488V560H0Z" fill="#dfe7f1" filter="url(#crayon)"/><path d="M0 506Q90 494 200 504T390 500" stroke="#c6d2e1" stroke-width="3" fill="none" filter="url(#crayon)"/>`
  // .ground is hidden where the tree stands in the page scene, which has its own forest and snow.
  return `<g class="ground">${trees}</g>${glow}${main}${star}<g class="ground">${drift}</g>${gifts}`
})()

const TONES = ['#2E6F5E', '#7A2E46', '#233D5A', '#C88D32', '#5a4a7a', '#8c3b4a']
const HALO = [
  null,
  { r: 12, opacity: 0.7 },
  { r: 16, opacity: 0.9 },
  { r: 21, opacity: 1 },
] as const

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
      <g transform={`translate(${slot.x.toFixed(1)} ${slot.y.toFixed(1)})`}>
        {halo && <circle className="halo" r={halo.r} fill="url(#glow)" opacity={halo.opacity} />}
        <path d="M0 -12V-6" stroke="#d8c49a" strokeWidth="1" />
        <g transform={`rotate(${slot.rot.toFixed(1)})`}>
          <rect
            className="tag"
            x="-6"
            y="-6"
            width="12"
            height="15"
            rx="2"
            fill={cardTemplate(card.template).accent}
            stroke={mine ? '#f2c46d' : 'rgb(0 0 0 / .35)'}
            strokeWidth={mine ? 2 : 1}
          />
          <path d="M-5 -4q5 -3 10 0" stroke="#eef3f8" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cy="3" r="3.6" fill={TONES[index % TONES.length]} stroke="#f4efe4" strokeWidth=".9" />
          {card.author.avatarPath ? (
            <image
              href={avatarUrl(card.author.avatarPath)}
              x="-3.2"
              y="-0.2"
              width="6.4"
              height="6.4"
              preserveAspectRatio="xMidYMid slice"
              style={{ clipPath: 'circle(50%)' }}
            />
          ) : (
            <>
              <circle cy="2.2" r="1.15" fill="#f4efe4" opacity=".85" />
              <path d="M-1.9 5.1a1.9 1.6 0 0 1 3.8 0" fill="#f4efe4" opacity=".85" />
            </>
          )}
        </g>
        {sparkle >= 2 && (
          <path
            className="spark"
            d="M9 -14l1.2 3 3 1.2-3 1.2L9 -5.6l-1.2-3-3-1.2 3-1.2z"
            fill="#fff3c9"
            style={{ animationDelay: `${(index % 5) * 0.4}s` }}
          />
        )}
        {sparkle === 3 && (
          <path
            className="spark"
            d="M-11 -4l1 2.4 2.4 1-2.4 1L-11 3l-1-2.4-2.4-1 2.4-1z"
            fill="#fff3c9"
            style={{ animationDelay: `${(index % 3) * 0.7 + 0.3}s` }}
          />
        )}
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
  const [pointed, setPointed] = useState<number | null>(null)
  const pointedCard = pointed === null ? null : hungCards?.[pointed]
  const label = !cards ? '공개 트리' : hung === 0 ? '공개 트리, 아직 걸린 카드 없음' : `공개 트리, ${TREE_SLOTS.length}칸 중 ${hung}칸에 카드${count !== null && count > hung ? `, 전체 ${count}장` : ''}`
  return (
    <svg className="treesvg" viewBox={`0 0 ${TREE_VIEW.w} ${TREE_VIEW.h}`} role="group" aria-label={label}>
      <Art html={SCENE} />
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
                transform={`translate(${TREE_SLOTS[i].x.toFixed(1)} ${TREE_SLOTS[i].y.toFixed(1)})`}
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
              <g key={i} transform={`translate(${TREE_SLOTS[i].x.toFixed(1)} ${TREE_SLOTS[i].y.toFixed(1)})`}>
                {EMPTY_SLOT}
              </g>
            ),
          )}
        </g>
      )}
      {/* Whose card the pointer is on, over every ornament. The link's aria-label says it to screen readers. */}
      {pointed !== null && pointedCard && (
        <text className="nametip" x={TREE_SLOTS[pointed].x} y={TREE_SLOTS[pointed].y - 15} aria-hidden="true">
          {pointedCard.author.nickname}
        </text>
      )}
    </svg>
  )
}
