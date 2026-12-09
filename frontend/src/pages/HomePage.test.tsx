import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import type { TreeCard } from '../features/tree/api'
import { Tree } from './HomePage'

const card = (id: string, template: string, nickname: string): TreeCard => ({
  id,
  userId: `u-${id}`,
  template,
  drawingPath: null,
  stickers: [],
  letter: '',
  likeCount: 0,
  hidden: false,
  createdAt: new Date(0),
  author: { nickname, avatarPath: 'a.png' },
})

test('hangs each card as a tag with its template art, the author only in the link name', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <Tree cards={[card('1', 'cookie', '산타'), card('2', 'retired', '루돌프')]} />
    </MemoryRouter>,
  )
  expect(html).toContain('aria-label="산타의 카드"')
  expect(html).toContain('aria-label="루돌프의 카드"')
  expect(html).toContain('🍪')
  // An unknown template falls back to the first one in the catalog.
  expect(html).toContain('❄️')
  // No avatar image on the tag.
  expect(html).not.toContain('a.png')
})
