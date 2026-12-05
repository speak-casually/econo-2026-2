import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { DEFAULT_SIZE } from '../features/gift/boxShape'
import type { BoxArt } from '../features/gift/gift'
import { parseLayout } from '../features/gift/layout'
import type { OpenedGift } from '../features/gift/open'
import { GiftContents } from './OpenPage'

const ART: BoxArt = { boxColor: 'red', ribbonColor: 'gold', size: DEFAULT_SIZE, faces: {}, stickers: [] }
const GIFT: OpenedGift = {
  boxId: 'b1',
  kind: 'designated',
  openedAt: '2026-12-25T00:00:00Z',
  sender: { nickname: '민지', avatarPath: null },
  letter: '메리 크리스마스',
  photoPaths: ['u/a.jpg'],
  youtubeId: null,
  letterDrawingPath: null,
  layout: null,
}
const LAYOUT = parseLayout({
  letter: { paper: 'check', font: 'jua', size: 20, x: 0.3, y: 0.4, r: -8 },
  photos: [{ frame: 'pola', paths: ['u/a.jpg'], x: 0.7, y: 0.6, r: 6 }],
  record: null,
})

const html = (gift: OpenedGift) => renderToStaticMarkup(<MemoryRouter><GiftContents gift={gift} art={ART} /></MemoryRouter>)

test('a gift with a layout opens as a tray of its things, each one a button to read', () => {
  const shown = html({ ...GIFT, layout: LAYOUT })
  expect(shown).toContain('aria-label="편지"')
  expect(shown).toContain('aria-label="폴라로이드 사진"')
  expect(shown).toContain('상자 속 물품을 눌러 보세요')
  // The text lies in the letter's sheet, which opens on a tap.
  expect(shown).not.toContain('<p class="break-words')
})

test('a gift from before the layouts keeps the plain letter and photo grid', () => {
  const shown = html(GIFT)
  expect(shown).toContain('<p class="break-words whitespace-pre-wrap">메리 크리스마스</p>')
  expect(shown).toContain('사진</span>')
  expect(shown).not.toContain('상자 속 물품을 눌러 보세요')
})
