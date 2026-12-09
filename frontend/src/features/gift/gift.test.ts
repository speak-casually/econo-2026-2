/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'
import { DEFAULT_SIZE } from './boxShape'
import {
  addSticker,
  applyTemplate,
  applyUploads,
  draftArt,
  draftFrom,
  draftPhotos,
  draftProblem,
  emptyDraft,
  entryDraftKey,
  forgetAllEntryDrafts,
  forgetEntryDraft,
  loadEntryDraft,
  storeEntryDraft,
  GIFT_LOOK,
  GIFT_STICKER_MAX,
  giftColor,
  giftFailure,
  GIFT_FAILURE,
  isGiftBoxInput,
  parseStickers,
  startUploads,
  TEMPLATES,
  templateOf,
  toGiftBoxInput,
  validateGift,
  withDrawing,
  type GiftBoxInput,
  type GiftDraft,
  type GiftDrawing,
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

const group = (key: string, photos: GiftPhoto[], over: Partial<GiftDraft['photoGroups'][number]> = {}): GiftDraft['photoGroups'][number] => ({
  key,
  frame: 'plain',
  photos,
  at: { x: 0.3, y: 0.4, r: 0 },
  ...over,
})

test('toGiftBoxInput sends the uploaded photo paths and the song id, and the box as drawn', () => {
  const photos: GiftPhoto[] = [
    { key: 'a', status: 'ready', preview: 'blob:a', path: 'me/a.jpg' },
    { key: 'b', status: 'ready', preview: null, path: 'me/b.jpg' },
  ]
  const input = toGiftBoxInput(draft({ photoGroups: [group('g', photos, { frame: 'four' })], music: { videoId: 'E8gmARGvPlI', meta: null } }))
  expect(input).toMatchObject({
    box_color: 'white',
    ribbon_color: 'red',
    stickers: [],
    letter: null,
    photo_paths: ['me/a.jpg', 'me/b.jpg'],
    youtube_id: 'E8gmARGvPlI',
    size: DEFAULT_SIZE,
    faces: {},
    spot: null,
    letter_drawing_path: null,
  })
  expect(input.layout?.photos).toEqual([{ frame: 'four', paths: ['me/a.jpg', 'me/b.jpg'], x: 0.3, y: 0.4, r: 0 }])
  expect(input.layout?.record).toMatchObject({ title: '' })
  expect(input.layout?.letter).toBeNull()
})

const uploading = (key: string): GiftPhoto => ({ key, status: 'uploading', preview: `blob:${key}` })

test('a photo still uploading or failed blocks sending, even with a letter', () => {
  const letter = '편지'
  expect(draftProblem(draft({ letter, photoGroups: [group('g', [uploading('a')])] }))).toBe('photo_uploading')
  const failed: GiftPhoto = { key: 'a', status: 'failed', preview: 'blob:a', jpeg: new Blob() }
  expect(draftProblem(draft({ letter, photoGroups: [group('g', [failed])] }))).toBe('photo_failed')
  expect(draftProblem(draft({ letter }))).toBeNull()
  expect(draftProblem(draft())).toBe('empty')
})

test('editing a box keeps its stored colors, even ones this build does not know', () => {
  const stored = box({ box_color: 'retired', ribbon_color: 'silver', letter: '편지', photo_paths: ['me/a.jpg'] })
  const edited = draftFrom(stored, new Map([['me/a.jpg', 'https://signed/a']]))
  expect(draftPhotos(edited)).toEqual([{ key: 'me/a.jpg', status: 'ready', path: 'me/a.jpg', preview: 'https://signed/a' }])
  expect(toGiftBoxInput(edited)).toMatchObject(stored)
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
  }
  storeEntryDraft(entryDraftKey('u1', 'ab12cd34'), draft)
  storeEntryDraft(entryDraftKey('u1', null), { ...draft, letter: '만들기' })

  expect(loadEntryDraft(entryDraftKey('u1', 'ab12cd34'), String)).toEqual(draft)
  expect(loadEntryDraft(entryDraftKey('u1', null), String)?.letter).toBe('만들기')
  expect(loadEntryDraft(entryDraftKey('u1', 'zz99zz99'), String)).toBeNull()

  forgetEntryDraft(entryDraftKey('u1', 'ab12cd34'))
  expect(loadEntryDraft(entryDraftKey('u1', 'ab12cd34'), String)).toBeNull()
  expect(loadEntryDraft(entryDraftKey('u1', null), String)).not.toBeNull()
})

test('an entry box is kept per user: another account in the same browser starts fresh, and sign-out drops them all', () => {
  const storage = memoryStorage()
  vi.stubGlobal('localStorage', storage)
  storeEntryDraft(entryDraftKey('u1', 'ab12cd34'), { ...emptyDraft(), letter: 'A의 편지' })
  storeEntryDraft(entryDraftKey('u1', null), { ...emptyDraft(), letter: 'A의 만들기' })
  storage.entries.set('other', 'kept')

  expect(loadEntryDraft(entryDraftKey('u2', 'ab12cd34'), String)).toBeNull()
  expect(loadEntryDraft(entryDraftKey('u2', null), String)).toBeNull()

  forgetAllEntryDrafts()
  expect([...storage.entries.keys()]).toEqual(['other'])
})

test('a stored entry box in another shape, or storage that throws, gives a fresh box', () => {
  const storage = memoryStorage()
  vi.stubGlobal('localStorage', storage)
  storage.entries.set(entryDraftKey('u1', null), '{"box":{"box_color":1}}')
  expect(loadEntryDraft(entryDraftKey('u1', null), String)).toBeNull()
  storage.entries.set(entryDraftKey('u1', null), 'not json')
  expect(loadEntryDraft(entryDraftKey('u1', null), String)).toBeNull()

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
  expect(loadEntryDraft(entryDraftKey('u1', null), String)).toBeNull()
  expect(() => forgetEntryDraft(entryDraftKey('u1', null))).not.toThrow()
})

test('every gift color class has its token in index.css', () => {
  // Vitest compiles CSS imports to nothing, so read the file itself.
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8')
  for (const c of [...GIFT_LOOK.box, ...GIFT_LOOK.ribbon]) {
    expect(css).toContain(`--color-${c.swatch.replace(/^bg-/, '')}:`)
  }
})

test.each(TEMPLATES)('the $label template sets its box and ribbon and is found again from them', (t) => {
  const picked = applyTemplate(draft({ boxColor: 'retired', ribbonColor: 'silver' }), t.id)
  expect(toGiftBoxInput(picked)).toMatchObject({ box_color: t.box, ribbon_color: t.ribbon })
  expect(templateOf(picked.boxColor, picked.ribbonColor)).toBe(t)
  // And back through a stored box.
  const again = draftFrom(toGiftBoxInput(picked))
  expect(templateOf(again.boxColor, again.ribbonColor)).toBe(t)
})

test('a template can be the one with no ribbon, and a box of colors from before templates matches none', () => {
  expect(TEMPLATES.some((t) => t.ribbon === 'none')).toBe(true)
  expect(toGiftBoxInput(applyTemplate(draft(), 'white')).ribbon_color).toBe('none')
  expect(templateOf('green', 'silver')).toBeNull()
  expect(applyTemplate(draft(), 'no-such-template')).toEqual(draft())
})

test('every template draws with colors the look table knows', () => {
  for (const t of TEMPLATES) {
    expect(GIFT_LOOK.box.map((c) => c.id)).toContain(t.box)
    if (t.ribbon !== 'none') expect(GIFT_LOOK.ribbon.map((c) => c.id)).toContain(t.ribbon)
  }
})

const full = (): GiftBoxInput =>
  box({
    letter: '편지',
    photo_paths: ['me/a.jpg', 'me/b.jpg', 'me/c.jpg'],
    youtube_id: 'E8gmARGvPlI',
    size: { w: 90, d: 160, h: 200 },
    faces: { front: 'me/f.png', top: 'me/t.png' },
    spot: { x: 0.4, y: 0.6 },
    letter_drawing_path: 'me/l.png',
    layout: {
      letter: { paper: 'snow', font: 'pen', size: 22, x: 0.3, y: 0.4, r: -8 },
      photos: [
        { frame: 'four', paths: ['me/a.jpg', 'me/b.jpg'], x: 0.7, y: 0.6, r: 6 },
        { frame: 'pola', paths: ['me/c.jpg'], x: 0.2, y: 0.7, r: 0 },
      ],
      record: { color: '#9ED8C3', title: '겨울 노래', x: 0.45, y: 0.7, r: -3 },
    },
  })

test('a full box survives being opened for editing and saved again, as the backend sees it', () => {
  const stored = full()
  expect(toGiftBoxInput(draftFrom(stored))).toEqual(stored)
})

test('the drawings of a stored box keep their paths and show through the previews given', () => {
  const edited = draftFrom(full(), new Map([['me/f.png', 'https://faces/f.png'], ['me/l.png', 'https://signed/l.png']]))
  expect(edited.faces.front).toEqual({ status: 'ready', path: 'me/f.png', url: 'https://faces/f.png' })
  expect(edited.faces.top).toEqual({ status: 'ready', path: 'me/t.png', url: null })
  expect(edited.letterDrawing).toEqual({ status: 'ready', path: 'me/l.png', url: 'https://signed/l.png' })
  expect(draftArt(edited).faces).toEqual({ front: 'https://faces/f.png' })
})

test('a box from before the six steps opens with defaults and keeps its photos as loose plain ones', () => {
  const old = box({ letter: '편지', photo_paths: ['me/a.jpg', 'me/b.jpg'] })
  const edited = draftFrom(old)
  expect(edited.size).toEqual(DEFAULT_SIZE)
  expect(edited.spot).toBeNull()
  expect(edited.faces).toEqual({})
  expect(edited.photoGroups.map((g) => [g.frame, g.photos.length])).toEqual([['plain', 1], ['plain', 1]])
  expect(toGiftBoxInput(edited).photo_paths).toEqual(['me/a.jpg', 'me/b.jpg'])
})

test('a layout that names photos the box does not hold, or twice, does not duplicate or invent photos', () => {
  const edited = draftFrom(
    box({
      photo_paths: ['me/a.jpg', 'me/b.jpg'],
      layout: {
        letter: null,
        photos: [
          { frame: 'four', paths: ['me/a.jpg', 'me/ghost.jpg'], x: 0.5, y: 0.5, r: 0 },
          { frame: 'pola', paths: ['me/a.jpg'], x: 0.5, y: 0.5, r: 0 },
        ],
        record: null,
      },
    }),
  )
  expect(edited.photoGroups.map((g) => g.photos.map((p) => p.key))).toEqual([['me/a.jpg'], ['me/b.jpg']])
})

test('a letter drawing and the letter styling are not sent without the letter text', () => {
  const withDrawing = draft({ letter: '', letterDrawing: { status: 'ready', path: 'me/l.png', url: null } })
  const input = toGiftBoxInput({ ...withDrawing, music: { videoId: 'E8gmARGvPlI', meta: null } })
  expect(input.letter_drawing_path).toBeNull()
  expect(input.layout?.letter).toBeNull()
})

const blob = () => new Blob(['png'])
const drawn = (status: 'pending' | 'failed' | 'uploading' = 'pending'): GiftDrawing => ({ status, blob: blob(), url: 'blob:x' })

test('a drawing that has not gone up is left out of the box and blocks sending only while it is on its way', () => {
  const pending = draft({ letter: '편지', faces: { front: drawn() } })
  expect(toGiftBoxInput(pending).faces).toEqual({})
  expect(draftProblem(pending)).toBeNull()
  expect(draftProblem(draft({ letter: '편지', faces: { front: drawn('uploading') } }))).toBe('drawing_uploading')
  expect(draftProblem(draft({ letter: '편지', letterDrawing: drawn('uploading') }))).toBe('drawing_uploading')
  expect(draftProblem(draft({ letter: '편지', faces: { front: drawn('failed') } }))).toBeNull()
})

test('starting uploads takes every unsent drawing, failed ones again, once', () => {
  const d = draft({ faces: { front: drawn(), top: drawn('failed'), left: drawn('uploading'), back: { status: 'ready', path: 'me/b.png', url: null } }, letterDrawing: drawn() })
  const started = startUploads(d)
  expect(started.todo.map((t) => t.id).sort()).toEqual(['front', 'letter', 'top'])
  expect(started.draft.faces.front?.status).toBe('uploading')
  expect(started.draft.letterDrawing?.status).toBe('uploading')
  // Sent already: nothing left to send the second time.
  expect(startUploads(started.draft).todo).toEqual([])
  // Moving between steps sends the faces only; the letter's drawing waits for the save.
  const faces = startUploads(d, false)
  expect(faces.todo.map((t) => t.id).sort()).toEqual(['front', 'top'])
  expect(faces.draft.letterDrawing?.status).toBe('pending')
})

test('finished uploads fill in their paths, failures can be retried, and a drawing redrawn meanwhile is not overwritten', () => {
  const { draft: going, todo } = startUploads(draft({ faces: { front: drawn(), top: drawn() }, letterDrawing: drawn() }))
  const [front, top, letter] = [todo.find((t) => t.id === 'front')!, todo.find((t) => t.id === 'top')!, todo.find((t) => t.id === 'letter')!]
  const redrawn = drawn()
  const raced = withDrawing(going, 'top', redrawn)
  const done = applyUploads(raced, [
    { id: 'front', slot: front.slot, path: 'me/f.png' },
    { id: 'top', slot: top.slot, path: 'me/t.png' },
    { id: 'letter', slot: letter.slot, path: null },
  ])
  expect(done.faces.front).toEqual({ status: 'ready', path: 'me/f.png', url: 'blob:x' })
  expect(done.faces.top).toBe(redrawn)
  expect(done.letterDrawing?.status).toBe('failed')
  expect(startUploads(done).todo.map((t) => t.id).sort()).toEqual(['letter', 'top'])
  expect(toGiftBoxInput(done).faces).toEqual({ front: 'me/f.png' })
})

test('a box in the old shape is accepted as it is, and the new parts only in the right outer shape', () => {
  expect(isGiftBoxInput(box())).toBe(true)
  expect(isGiftBoxInput(full())).toBe(true)
  expect(isGiftBoxInput({ ...box(), layout: null, faces: null, spot: null, letter_drawing_path: null })).toBe(true)
  for (const bad of [{ size: 3 }, { faces: 'front' }, { spot: [1, 2] }, { layout: 'x' }, { letter_drawing_path: 5 }]) {
    expect(isGiftBoxInput({ ...box(), ...bad })).toBe(false)
  }
})

test('a malformed size, faces or layout inside an accepted box is fixed when the draft is made', () => {
  const messy: unknown = {
    ...box({ letter: '편지' }),
    size: { w: 5000, d: 'x' },
    faces: { front: 3, side: 'me/x.png', top: 'me/t.png' },
    spot: { x: 9, y: 'low' },
    layout: { letter: { paper: 'gold', font: 99, size: -4 }, photos: ['x', { paths: 3 }], record: 'disc' },
  }
  expect(isGiftBoxInput(messy)).toBe(true)
  const edited = draftFrom(messy as GiftBoxInput)
  expect(edited.size).toEqual({ ...DEFAULT_SIZE, w: 200 })
  expect(Object.keys(edited.faces)).toEqual(['top'])
  expect(edited.spot).toBeNull()
  expect(edited.letterStyle).toEqual({ paper: 'line', font: 'gowun', size: 14 })
  expect(edited.photoGroups).toEqual([])
})

test('an entry box with drawings keeps only the uploaded ones across a reload', () => {
  const storage = memoryStorage()
  vi.stubGlobal('localStorage', storage)
  const d = draft({
    letter: '편지',
    faces: { front: { status: 'ready', path: 'me/f.png', url: 'https://faces/f.png' }, top: drawn() },
    size: { w: 100, d: 100, h: 100 },
    spot: { x: 0.3, y: 0.5 },
  })
  storeEntryDraft(entryDraftKey('u1', null), d)
  const back = loadEntryDraft(entryDraftKey('u1', null), String)
  expect(Object.keys(back?.faces ?? {})).toEqual(['front'])
  expect(back?.size).toEqual({ w: 100, d: 100, h: 100 })
  expect(back?.spot).toEqual({ x: 0.3, y: 0.5 })
})

test('an entry box reloaded from storage still shows its face drawings', () => {
  vi.stubGlobal('localStorage', memoryStorage())
  const key = entryDraftKey('u1', null)
  storeEntryDraft(key, { ...emptyDraft(), letter: '편지', faces: { front: { status: 'ready', path: 'f.png', url: 'https://x/f.png' } } })
  const loaded = loadEntryDraft(key, (path) => `https://files/gift-faces/${path}`)
  expect(loaded && draftArt(loaded).faces).toEqual({ front: 'https://files/gift-faces/f.png' })
  expect(loaded && toGiftBoxInput(loaded).faces).toEqual({ front: 'f.png' })
})
