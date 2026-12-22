import { afterEach, expect, test, vi } from 'vitest'
import {
  addSticker,
  draftFrom,
  draftProblem,
  emptyDraft,
  entryDraftKey,
  forgetAllEntryDrafts,
  forgetEntryDraft,
  loadEntryDraft,
  storeEntryDraft,
  GIFT_LOOK,
  GIFT_STICKER_MAX,
  isOverBox,
  STICKER_SLOTS,
  giftColor,
  giftFailure,
  giftHex,
  GIFT_FAILURE,
  GIFT_PRESETS,
  moveSticker,
  turnSticker,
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
  faces: {},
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
    faces: {},
  })
})

test('the box drawing is sent on every save: the stored one, a newly uploaded one, or none', () => {
  const stored = draftFrom(box({ letter: '편지', faces: { front: 'me/old.png' } }))
  expect(stored.face).toBe('me/old.png')
  expect(toGiftBoxInput(stored).faces).toEqual({ front: 'me/old.png' })
  expect(toGiftBoxInput(stored, 'me/new.png').faces).toEqual({ front: 'me/new.png' })
  expect(toGiftBoxInput(stored, null).faces).toEqual({})
  expect(draftFrom(box({ faces: undefined })).face).toBeNull()
})

test('a moved sticker stays on the box and clear of the bow', () => {
  const stickers = [{ id: 'star', x: 0.3, y: 0.6 }, { id: 'bell', x: 0.7, y: 0.6 }]
  expect(moveSticker(stickers, 1, 0.5, 0.8)).toEqual([stickers[0], { id: 'bell', x: 0.5, y: 0.8 }])
  expect(moveSticker(stickers, 0, -2, -2)[0]).toEqual({ id: 'star', x: 0.24, y: 0.39 })
  expect(moveSticker(stickers, 0, 9, 9)[0]).toEqual({ id: 'star', x: 0.76, y: 0.86 })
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

test('a sticker dropped from the list lands where it was let go, pulled fully onto the box', () => {
  expect(addSticker([], 'star', { x: 0.6, y: 0.7 })).toEqual([{ id: 'star', x: 0.6, y: 0.7 }])
  expect(addSticker([], 'star', { x: 0.13, y: 0.92 })).toEqual([{ id: 'star', x: 0.24, y: 0.86 }])
  const full = Array.from({ length: GIFT_STICKER_MAX }, () => ({ id: 'star', x: 0.5, y: 0.5 }))
  expect(addSticker(full, 'star', { x: 0.6, y: 0.7 })).toBe(full)
})

test('only the lid and the body count as the box, not the bow or the space around it', () => {
  expect(isOverBox(0.5, 0.6)).toBe(true)
  expect(isOverBox(0.14, 0.35)).toBe(true)
  expect(isOverBox(0.5, 0.2)).toBe(false)
  expect(isOverBox(0.05, 0.6)).toBe(false)
  expect(isOverBox(0.5, 1.4)).toBe(false)
})

test('every spot a tapped sticker takes is fully on the box', () => {
  for (const s of STICKER_SLOTS) expect(moveSticker([{ id: 'star', ...s }], 0, s.x, s.y)[0]).toEqual({ id: 'star', ...s })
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
  expect(parseStickers([{ id: 'star', x: 0.3, y: 0.5 }, { id: 3 }, null, 'x'])).toEqual([{ id: 'star', x: 0.3, y: 0.5 }])
  expect(parseStickers({ id: 'star' })).toEqual([])
})

test('a stored sticker placed off the box is pulled back onto it', () => {
  expect(parseStickers([{ id: 'star', x: 40, y: -3 }])).toEqual([{ id: 'star', x: 0.76, y: 0.39 }])
})

test('a box carried through router state is accepted only in the input shape', () => {
  expect(isGiftBoxInput(box({ letter: '편지', stickers: [{ id: 'star', x: 0.2, y: 0.5 }] }))).toBe(true)
  expect(isGiftBoxInput({ ...box(), stickers: [{ id: 'star' }] })).toBe(false)
  expect(isGiftBoxInput({ ...box(), photo_paths: null })).toBe(false)
  expect(isGiftBoxInput(box({ faces: { front: 'me/a.png' } }))).toBe(true)
  expect(isGiftBoxInput(box({ faces: undefined }))).toBe(true)
  expect(isGiftBoxInput({ ...box(), faces: { front: 3 } })).toBe(false)
  expect(isGiftBoxInput(null)).toBe(false)
})

const raised = (message: string) => ({ code: 'P0001', message })

test.each([
  ['already_sent', '이미 선물을 놓았어요'],
  ['empty_contents', '편지, 사진, 음반 중 하나는 넣어 주세요'],
  ['invalid_recipient', '받을 수 없는 사람이에요'],
  ['invalid_photo_path', '사진을 다시 올려 주세요'],
  ['not_sender', '내가 보낸 선물만 고칠 수 있어요'],
  ['manito_box_locked', '이 그룹의 마니또 선물은 지울 수 없어요'],
  ['manito_box_required', '마니또 선물을 먼저 만들어 주세요'],
  ['deadline_passed', '마감됐어요'],
  ['group_full', '가득 찼어요'],
  ['rate_limited', '잠시 후 다시 시도해 주세요'],
  ['service_not_open', '12/21에 열려요'],
  ['invalid_gift_box', '상자를 다시 꾸며 주세요'],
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

test('a recipient the backend refuses leaves the form open, so the sender can switch to manito', () => {
  expect(GIFT_FAILURE[giftFailure(raised('invalid_recipient'))].settled).toBe(false)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const memoryStorage = () => {
  const entries = new Map<string, string>()
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
    key: (i: number) => [...entries.keys()][i] ?? null,
    get length() {
      return entries.size
    },
  }
}

test('an entry box is kept per invite code and once for group create, and comes back after a reload', () => {
  const storage = memoryStorage()
  vi.stubGlobal('localStorage', storage)
  const draft: GiftDraft = {
    ...emptyDraft(),
    boxColor: 'navy',
    stickers: [{ id: 'star', x: 0.2, y: 0.45 }],
    letter: '메리 크리스마스',
    music: { videoId: 'dQw4w9WgXcQ', meta: { title: '캐롤', author: '산타' } },
    strokes: [{ tool: 'pen', c: '#f3f6fa', size: 1, seed: 7, p: [[0.4, 0.6], [0.5, 0.7]] }],
  }
  storeEntryDraft(entryDraftKey('u1', 'ab12cd34'), draft)
  storeEntryDraft(entryDraftKey('u1', null), { ...draft, letter: '만들기' })

  expect(loadEntryDraft(entryDraftKey('u1', 'ab12cd34'))).toEqual(draft)
  expect(loadEntryDraft(entryDraftKey('u1', null))?.letter).toBe('만들기')
  expect(loadEntryDraft(entryDraftKey('u1', 'zz99zz99'))).toBeNull()

  forgetEntryDraft(entryDraftKey('u1', 'ab12cd34'))
  expect(loadEntryDraft(entryDraftKey('u1', 'ab12cd34'))).toBeNull()
  expect(loadEntryDraft(entryDraftKey('u1', null))).not.toBeNull()
})

test('photos already uploaded come back with a stored entry box, and one still uploading does not', () => {
  vi.stubGlobal('localStorage', memoryStorage())
  const key = entryDraftKey('u1', 'ab12cd34')
  storeEntryDraft(key, {
    ...emptyDraft(),
    photos: [
      { key: 'a', status: 'ready', preview: 'blob:a', path: 'u1/a.jpg' },
      { key: 'b', status: 'uploading', preview: 'blob:b' },
    ],
  })
  expect(loadEntryDraft(key)?.photos).toEqual([{ key: 'u1/a.jpg', status: 'ready', preview: null, path: 'u1/a.jpg' }])
})

test('an entry box is kept per user: another account in the same browser starts fresh, and sign-out drops them all', () => {
  const storage = memoryStorage()
  vi.stubGlobal('localStorage', storage)
  storeEntryDraft(entryDraftKey('u1', 'ab12cd34'), { ...emptyDraft(), letter: 'A의 편지' })
  storeEntryDraft(entryDraftKey('u1', null), { ...emptyDraft(), letter: 'A의 만들기' })
  storage.entries.set('other', 'kept')

  expect(loadEntryDraft(entryDraftKey('u2', 'ab12cd34'))).toBeNull()
  expect(loadEntryDraft(entryDraftKey('u2', null))).toBeNull()

  forgetAllEntryDrafts()
  expect([...storage.entries.keys()]).toEqual(['other'])
})

test('a stored entry box in another shape, or storage that throws, gives a fresh box', () => {
  const storage = memoryStorage()
  vi.stubGlobal('localStorage', storage)
  storage.entries.set(entryDraftKey('u1', null), '{"box":{"box_color":1}}')
  expect(loadEntryDraft(entryDraftKey('u1', null))).toBeNull()
  storage.entries.set(entryDraftKey('u1', null), 'not json')
  expect(loadEntryDraft(entryDraftKey('u1', null))).toBeNull()

  vi.stubGlobal('localStorage', {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    },
    removeItem() {
      throw new Error('blocked')
    },
  })
  expect(() => storeEntryDraft(entryDraftKey('u1', null), emptyDraft())).not.toThrow()
  expect(loadEntryDraft(entryDraftKey('u1', null))).toBeNull()
  expect(() => forgetEntryDraft(entryDraftKey('u1', null))).not.toThrow()
})

test('every color id the first build stored still draws as itself, and every preset uses known ids', () => {
  for (const id of ['red', 'green', 'navy', 'pink']) expect(giftColor('box', id).id).toBe(id)
  for (const id of ['gold', 'silver', 'white', 'red']) expect(giftColor('ribbon', id).id).toBe(id)
  for (const p of GIFT_PRESETS) {
    expect(giftColor('box', p.box).id).toBe(p.box)
    expect(giftColor('ribbon', p.ribbon).id).toBe(p.ribbon)
  }
  expect(giftHex('box', 'retired')).toBe(GIFT_LOOK.box[0].hex)
  for (const id of ['star', 'snowflake', 'heart', 'bell', 'candy', 'holly']) expect(GIFT_LOOK.stickers.some((s) => s.id === id)).toBe(true)
})

test('a sticker turns all the way round, stays put while turning, and keeps its turn through a save', () => {
  const stickers = [{ id: 'star', x: 0.5, y: 0.6 }]
  expect(turnSticker(stickers, 0, 90)).toEqual([{ id: 'star', x: 0.5, y: 0.6, r: 90 }])
  expect(turnSticker(stickers, 0, -30)[0].r).toBe(330)
  expect(turnSticker(stickers, 0, 720)).toEqual(stickers)
  expect(moveSticker(turnSticker(stickers, 0, 45), 0, 0.4, 0.7)[0]).toEqual({ id: 'star', x: 0.4, y: 0.7, r: 45 })
  expect(parseStickers([{ id: 'star', x: 0.5, y: 0.6, r: 45.4 }, { id: 'bell', x: 0.5, y: 0.6, r: 'x' }])).toEqual([
    { id: 'star', x: 0.5, y: 0.6, r: 45 },
  ])
})
