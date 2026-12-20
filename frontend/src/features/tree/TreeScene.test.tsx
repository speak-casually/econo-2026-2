import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import type { TreeCard } from './api'
import { TreeScene } from './TreeScene'

const card = (id: string, likeCount: number): TreeCard => ({
  id,
  userId: `u-${id}`,
  template: 'snowflake',
  drawingPath: null,
  stickers: [],
  letter: '안녕',
  likeCount,
  hidden: false,
  createdAt: new Date('2026-12-20T00:00:00Z'),
  author: { nickname: `닉-${id}`, avatarPath: null },
})

const renderTree = (cards: TreeCard[] | null, onEmpty: (() => void) | null = null) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <TreeScene cards={cards} count={cards?.length ?? null} myCardId={cards?.[0]?.id ?? null} onEmpty={onEmpty} />
    </MemoryRouter>,
  )

test('renders responsive desktop and mobile tree artwork without inline svg filters', () => {
  const html = renderTree(null)
  expect(html).toMatch(/<picture[^>]*class="treeart"/)
  expect(html).toMatch(/<source media="\(min-width: 1024px\) and \(min-height: 600px\)"/)
  expect(html).toMatch(/<img[^>]*width="390"[^>]*height="560"/)
  expect(html).not.toContain('filter="url(#crayon')
})

test('renders card ornaments in the svg overlay and sparkle stars outside the svg by like tier', () => {
  const html = renderTree([card('a', 0), card('b', 5), card('c', 20), card('d', 50)])
  expect(html).toContain('href="/cards/a"')
  expect(html).toContain('닉-a의 카드, 좋아요 0, 내 카드')
  expect(html).toContain('data-sparkle="0"')
  expect(html).toContain('data-sparkle="1"')
  expect(html).toContain('data-sparkle="2"')
  expect(html).toContain('data-sparkle="3"')
  const svgPart = html.slice(html.indexOf('<svg'), html.indexOf('</svg>'))
  expect(svgPart).not.toContain('class="spark')
  const sparks = html.match(/class="spark(?:\s+sm)?"/g) ?? []
  expect(sparks).toHaveLength(3)
})

test('marks empty slots as interactive buttons only when onEmpty is provided', () => {
  const staticHtml = renderTree([card('a', 1)], null)
  expect(staticHtml).not.toContain('aria-label="빈 자리"')
  const interactiveHtml = renderTree([card('a', 1)], () => {})
  expect(interactiveHtml).toContain('aria-label="빈 자리"')
})
