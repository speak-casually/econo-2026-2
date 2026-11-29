/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import {
  addSticker,
  draftFrom,
  draftProblem,
  emptyDraft,
  GIFT_LOOK,
  GIFT_STICKER_MAX,
  giftColor,
  giftFailure,
  GIFT_FAILURE,
  isGiftBoxInput,
  parseStickers,
  toGiftBoxInput,
  validateGift,
  type GiftBoxInput,
  type GiftDraft,
  type GiftPhoto,
} from './gift'

const box = (over: Partial<GiftBoxInput> = {}): GiftBoxInput => ({
  box_color: 'red',
  ribbon_color: 'gold',
  stickers: [],
  letter: null,
  photo_paths: [],
  youtube_id: null,
  ...over,
})

const paths = (n: number) => Array.from({ length: n }, (_, i) => `me/${i}.jpg`)

test.each<[string, Partial<GiftBoxInput>, ReturnType<typeof validateGift>]>([
  ['nothing inside', {}, 'empty'],
  ['a letter of only spaces', { letter: '  \n ' }, 'empty'],
  ['a 1000-character letter', { letter: '가'.repeat(1000) }, null],
  ['a 1001-character letter', { letter: '가'.repeat(1001) }, 'letter_too_long'],
  ['1000 emoji, counted as code points', { letter: '🎄'.repeat(1000) }, null],
  ['five photos', { photo_paths: paths(5) }, null],
  ['six photos', { photo_paths: paths(6) }, 'too_many_photos'],
  ['one photo only', { photo_paths: paths(1) }, null],
  ['a song only', { youtube_id: 'E8gmARGvPlI' }, null],
])('validateGift: %s', (_, over, problem) => expect(validateGift(box(over))).toBe(problem))

const draft = (over: Partial<GiftDraft> = {}): GiftDraft => ({ ...emptyDraft(), ...over })

test('toGiftBoxInput trims the letter and sends an empty one as null', () => {
  expect(toGiftBoxInput(draft({ letter: '  안녕  ' })).letter).toBe('안녕')
  expect(toGiftBoxInput(draft({ letter: '   ' })).letter).toBeNull()
})

test('toGiftBoxInput sends the uploaded photo paths and the song id', () => {
  const photos: GiftPhoto[] = [
    { key: 'a', status: 'ready', preview: 'blob:a', path: 'me/a.jpg' },
    { key: 'b', status: 'ready', preview: null, path: 'me/b.jpg' },
  ]
  expect(toGiftBoxInput(draft({ photos, music: { videoId: 'E8gmARGvPlI', meta: null } }))).toEqual({
    box_color: 'red',
    ribbon_color: 'gold',
    stickers: [],
    letter: null,
    photo_paths: ['me/a.jpg', 'me/b.jpg'],
    youtube_id: 'E8gmARGvPlI',
  })
})

test('a photo still uploading or failed blocks sending, even with a letter', () => {
  const letter = '편지'
  expect(draftProblem(draft({ letter, photos: [{ key: 'a', status: 'uploading', preview: 'blob:a' }] }))).toBe('photo_uploading')
  expect(draftProblem(draft({ letter, photos: [{ key: 'a', status: 'failed', preview: 'blob:a', jpeg: new Blob() }] }))).toBe('photo_failed')
  expect(draftProblem(draft({ letter }))).toBeNull()
  expect(draftProblem(draft())).toBe('empty')
})

test('editing a box keeps its stored colors, even ones this build does not know', () => {
  const stored = box({ box_color: 'retired', ribbon_color: 'silver', letter: '편지', photo_paths: ['me/a.jpg'] })
  const edited = draftFrom(stored, new Map([['me/a.jpg', 'https://signed/a']]))
  expect(edited.photos).toEqual([{ key: 'me/a.jpg', status: 'ready', path: 'me/a.jpg', preview: 'https://signed/a' }])
  expect(toGiftBoxInput(edited)).toEqual(stored)
  expect(giftColor('box', 'retired')).toBe(GIFT_LOOK.box[0])
})

test('stickers fill distinct spots up to 20, and one removed frees its spot', () => {
  let stickers = emptyDraft().stickers
  for (let i = 0; i < 25; i++) stickers = addSticker(stickers, 'star')
  expect(stickers).toHaveLength(GIFT_STICKER_MAX)
  expect(new Set(stickers.map((s) => `${s.x},${s.y}`)).size).toBe(GIFT_STICKER_MAX)
  const freed = stickers[3]
  const refilled = addSticker(stickers.filter((s) => s !== freed), 'bell')
  expect(refilled.at(-1)).toEqual({ id: 'bell', x: freed.x, y: freed.y })
})

test('stored stickers keep only well-formed entries', () => {
  expect(parseStickers([{ id: 'star', x: 0.2, y: 0.5 }, { id: 3 }, null, 'x'])).toEqual([{ id: 'star', x: 0.2, y: 0.5 }])
  expect(parseStickers({ id: 'star' })).toEqual([])
})

test('a box carried through router state is accepted only in the input shape', () => {
  expect(isGiftBoxInput(box({ letter: '편지', stickers: [{ id: 'star', x: 0.2, y: 0.5 }] }))).toBe(true)
  expect(isGiftBoxInput({ ...box(), stickers: [{ id: 'star' }] })).toBe(false)
  expect(isGiftBoxInput({ ...box(), photo_paths: null })).toBe(false)
  expect(isGiftBoxInput(null)).toBe(false)
})

const raised = (message: string) => ({ code: 'P0001', message })

test.each([
  ['already_sent', '이미 선물을 놓았어요'],
  ['empty_contents', '편지, 사진, 음반 중 하나는 넣어 주세요'],
  ['invalid_recipient', '받을 수 없는 사람이에요'],
  ['invalid_photo_path', '사진을 다시 올려 주세요'],
  ['not_sender', '내가 보낸 선물만 고칠 수 있어요'],
  ['manito_box_locked', '모두 마니또 선물은 지울 수 없어요'],
  ['manito_box_required', '마니또 선물을 먼저 만들어 주세요'],
  ['deadline_passed', '마감됐어요'],
])('the backend code %s shows %s', (code, message) => expect(GIFT_FAILURE[giftFailure(raised(code))].message).toBe(message))

test('an unknown code, a prototype key or a network error reads as failed and leaves the letter editable', () => {
  for (const e of [raised('boom'), raised('toString'), new TypeError('Failed to fetch'), null]) {
    expect(giftFailure(e)).toBe('failed')
  }
  expect(GIFT_FAILURE.failed.settled).toBe(false)
})

test('a box error leaves the box editable; the deadline keeps the letter for copying', () => {
  expect(GIFT_FAILURE[giftFailure(raised('empty_contents'))].settled).toBe(false)
  expect(GIFT_FAILURE[giftFailure(raised('manito_box_required'))].settled).toBe(false)
  expect(GIFT_FAILURE[giftFailure(raised('deadline_passed'))].settled).toBe(true)
})

test('every gift color class has its token in index.css', () => {
  // Vitest compiles CSS imports to nothing, so read the file itself.
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8')
  for (const c of [...GIFT_LOOK.box, ...GIFT_LOOK.ribbon]) {
    expect(css).toContain(`--color-${c.swatch.replace(/^bg-/, '')}:`)
  }
})
