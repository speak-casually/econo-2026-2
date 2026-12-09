import { expect, test } from 'vitest'
import { DEFAULT_SIZE } from './boxShape'
import { draftArt, type BoxArt } from './gift'
import { parseLayout } from './layout'
import { carolOnPlayerState, openedDraft, openFailure, openTitle, replyFailureMessage, validateReply, type OpenedGift } from './open'

test('openTitle reveals a manito sender and names a designated one', () => {
  expect(openTitle('manito', '서준')).toBe('🎁 마니또는 서준님이었어요')
  expect(openTitle('designated', '민지')).toBe('민지님의 선물')
})

test('openFailure reads the two open_gift codes and nothing else', () => {
  expect(openFailure({ code: 'P0001', message: 'not_opened_yet' })).toBe('not_opened_yet')
  expect(openFailure({ code: 'P0001', message: 'not_recipient' })).toBe('not_recipient')
  expect(openFailure({ code: 'PGRST202', message: 'Could not find the function public.open_gift(p_box_id)' })).toBe('failed')
  expect(openFailure(new TypeError('Failed to fetch'))).toBe('failed')
})

test('the carol pauses while the song plays and resumes on pause or end, not while buffering', () => {
  expect(carolOnPlayerState(1)).toBe('pause')
  expect(carolOnPlayerState(2)).toBe('resume')
  expect(carolOnPlayerState(0)).toBe('resume')
  for (const s of [-1, 3, 5]) expect(carolOnPlayerState(s)).toBeNull()
})

test('a reply is 1 to 50 characters, spaces alone do not count', () => {
  expect(validateReply('   ')).toBe('empty')
  expect(validateReply('고마워')).toBeNull()
  expect(validateReply(` ${'가'.repeat(50)} `)).toBeNull()
  expect(validateReply('가'.repeat(51))).toBe('too_long')
  expect(validateReply('🎄'.repeat(50))).toBeNull()
})

test('a second reply says 이미 답장했어요', () => {
  expect(replyFailureMessage({ code: '23505', message: 'duplicate key value' })).toBe('이미 답장했어요')
  expect(replyFailureMessage({ code: 'PGRST205', message: 'missing' })).toBe('요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요')
})

const ART: BoxArt = { boxColor: 'red', ribbonColor: 'gold', size: DEFAULT_SIZE, faces: {}, stickers: [] }
const GIFT: OpenedGift = {
  boxId: 'b1',
  kind: 'designated',
  openedAt: '2026-12-25T00:00:00Z',
  sender: { nickname: '민지', avatarPath: null },
  letter: '메리 크리스마스',
  photoPaths: ['u/a.jpg', 'u/b.jpg'],
  youtubeId: 'dQw4w9WgXcQ',
  letterDrawingPath: null,
  layout: null,
}

test('a gift with no layout opens whole: letter, each photo loose, the song under its own name', () => {
  const draft = openedDraft(GIFT, ART, new Map([['u/a.jpg', 'https://signed/a']]), '겨울 노래')
  expect(draft.letter).toBe('메리 크리스마스')
  expect(draft.photoGroups.map((g) => [g.frame, g.photos.map((p) => p.preview)])).toEqual([
    ['plain', ['https://signed/a']],
    ['plain', [null]],
  ])
  expect(draft.record.title).toBe('겨울 노래')
  expect(draft.music?.videoId).toBe('dQw4w9WgXcQ')
})

test('a stored layout puts things where the sender laid them, the photo frame and the letter drawing included', () => {
  const layout = {
    letter: { paper: 'snow', font: 'pen', size: 22, x: 0.3, y: 0.4, r: -8 },
    photos: [{ frame: 'pola', paths: ['u/a.jpg'], x: 0.7, y: 0.6, r: 6 }],
    record: { color: '#F4A7B9', title: '캐럴', x: 0.45, y: 0.7, r: -3 },
  } as const
  const draft = openedDraft(
    { ...GIFT, letterDrawingPath: 'u/d.png', layout: parseLayout(layout) },
    ART,
    new Map([['u/d.png', 'https://signed/d']]),
    '겨울 노래',
  )
  expect(draft.letterStyle).toEqual({ paper: 'snow', font: 'pen', size: 22 })
  expect(draft.letterAt).toEqual({ x: 0.3, y: 0.4, r: -8 })
  expect(draft.letterDrawing?.url).toBe('https://signed/d')
  // The layout names u/a.jpg only; u/b.jpg still shows up, loose.
  expect(draft.photoGroups.map((g) => [g.frame, g.photos.length])).toEqual([
    ['pola', 1],
    ['plain', 1],
  ])
  expect(draft.record).toEqual({ color: '#F4A7B9', title: '캐럴', at: { x: 0.45, y: 0.7, r: -3 } })
})

test('the opened tray keeps the box size and face drawings the sender chose', () => {
  const art: BoxArt = { ...ART, size: { w: 200, d: 80, h: 80 }, faces: { top: 'https://files/gift-faces/t.png' } }
  const draft = openedDraft(GIFT, art, new Map(), null)
  expect(draft.size).toEqual({ w: 200, d: 80, h: 80 })
  expect(draftArt(draft).faces).toEqual({ top: 'https://files/gift-faces/t.png' })
})
