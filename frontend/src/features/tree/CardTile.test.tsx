import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import type { TreeCard } from './api'
import { CardArt, CardFace } from './CardPreview'
import { CardTile } from './CardTile'

const card: TreeCard = {
  id: 'c1',
  userId: 'u1',
  groupId: 'g1',
  houseId: 'u2',
  template: 'tree',
  drawingPath: 'u1/pic.png',
  stickers: [],
  letter: '메리 크리스마스',
  likeCount: 3,
  commentCount: 2,
  hidden: false,
  createdAt: new Date(),
  author: { nickname: '루돌프', avatarPath: null },
}

const tile = () => renderToStaticMarkup(<MemoryRouter><CardTile card={card} deck={{ ids: ['c1'], index: 0 }} mine={false} /></MemoryRouter>)
const spoken = (html: string) => html.replace(/<span[^>]*aria-hidden="true"[^>]*>.*?<\/span>/g, '').replace(/<[^>]+>/g, '')

test('a tile is named by the words it shows, so a voice user can say what they see', () => {
  const html = tile()
  expect(html).not.toContain('aria-label')
  expect(spoken(html)).toBe('루돌프의 카드, 좋아요 3, 댓글 2')
})

test('a drawing in the list loads lazily at its stored size; elsewhere it loads at once', () => {
  expect(tile()).toMatch(/<img [^>]*width="480" height="640" loading="lazy"/)
  expect(renderToStaticMarkup(<CardArt template="tree" drawingPath="u1/pic.png" />)).not.toContain('loading=')
})

test('the flipping card is not a button named unlike the letter it holds', () => {
  const html = renderToStaticMarkup(<CardFace front={null} letter="편지" flipped={false} onFlip={() => {}} />)
  expect(html).not.toContain('role="button"')
  expect(html).not.toContain('aria-label')
})
