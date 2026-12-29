import { expect, test, vi } from 'vitest'

const invoke = vi.fn()
const insert = vi.fn()
const boxesShowing = vi.fn()
const selectSpy = vi.fn()
const eqSpy = vi.fn()
const orderSpy = vi.fn()
const upload = vi.fn()
const remove = vi.fn()
const createSignedUrls = vi.fn()
const rpcSpy = vi.fn()
const maybeSingleSpy = vi.fn()
const fromSpy = vi.fn((table: string) => ({
  insert,
  select: (cols: string) => {
    selectSpy(table, cols)
    const chain = {
      eq: (col: string, val: unknown) => {
        eqSpy(col, val)
        return chain
      },
      limit: boxesShowing,
      order: orderSpy,
      maybeSingle: maybeSingleSpy,
    }
    return chain
  },
}))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    functions: { invoke },
    from: fromSpy,
    rpc: rpcSpy,
    storage: { from: () => ({ upload, remove, createSignedUrls }) },
  },
}))

const { forgetScreens } = await import('../../lib/screenData')
const {
  cachedGiftPhotos,
  cachedOpenedGift,
  cachedReply,
  fetchReceivedGifts,
  fetchReply,
  lookupYoutube,
  openGift,
  removeGiftFace,
  reportGift,
  sendReply,
  signGiftPhotos,
  uploadGiftFace,
} = await import('./api')

test('a link already checked this session is not sent to youtube-meta again', async () => {
  invoke.mockResolvedValue({ data: { video_id: 'dQw4w9WgXcQ', title: '캐롤', author_name: '산타' }, error: null })
  const first = await lookupYoutube('https://youtu.be/dQw4w9WgXcQ')
  const again = await lookupYoutube(' https://youtu.be/dQw4w9WgXcQ ')
  expect(again).toEqual(first)
  expect(first).toEqual({ music: { videoId: 'dQw4w9WgXcQ', meta: { title: '캐롤', author: '산타' } } })
  expect(invoke).toHaveBeenCalledTimes(1)
})

test('a failed check is asked again next time', async () => {
  invoke.mockReset()
  invoke.mockResolvedValue({ data: null, error: new Error('network') })
  await lookupYoutube('https://youtu.be/aaaaaaaaaaa')
  await lookupYoutube('https://youtu.be/aaaaaaaaaaa')
  expect(invoke).toHaveBeenCalledTimes(2)
})

test('a gift report goes in as target type gift, and a second one from the same account reads as already reported', async () => {
  insert.mockResolvedValueOnce({ error: null })
  expect(await reportGift('box-1', 'spam')).toBe('reported')
  expect(insert).toHaveBeenCalledWith({ target_type: 'gift', target_id: 'box-1', reason: 'spam' })
  insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } })
  expect(await reportGift('box-1', 'abuse')).toBe('already')
})

test('a report the backend refuses names why; anything else throws', async () => {
  for (const code of ['not_recipient', 'not_opened_yet', 'rate_limited'] as const) {
    insert.mockResolvedValueOnce({ error: { code: 'P0001', message: code } })
    expect(await reportGift('box-1', 'other')).toBe(code)
  }
  insert.mockResolvedValueOnce({ error: { code: '42501', message: 'denied' } })
  await expect(reportGift('box-1', 'other')).rejects.toMatchObject({ code: '42501' })
})

test('a box drawing is stored under a name that says nothing about who drew it', async () => {
  upload.mockResolvedValue({ error: null })
  const path = await uploadGiftFace(new Blob())
  expect(path).toMatch(/^[0-9a-f-]{36}\.png$/)
  expect(upload).toHaveBeenCalledWith(path, expect.any(Blob), { contentType: 'image/png' })
})

test('a drawing a saved box still shows is kept, as after a save whose reply was lost', async () => {
  remove.mockReset()
  boxesShowing.mockResolvedValueOnce({ data: [{ id: 'box-1' }], error: null })
  await removeGiftFace('saved.png')
  boxesShowing.mockResolvedValueOnce({ data: null, error: { message: 'network' } })
  await removeGiftFace('unknown.png')
  expect(remove).not.toHaveBeenCalled()
})

test('a drawing no box shows is deleted', async () => {
  remove.mockReset()
  remove.mockResolvedValue({ error: null })
  boxesShowing.mockResolvedValueOnce({ data: [], error: null })
  await removeGiftFace('stray.png')
  expect(remove).toHaveBeenCalledWith(['stray.png'])
})

test('fetchReceivedGifts loads my boxes of every round of the group, without created_at', async () => {
  selectSpy.mockReset()
  eqSpy.mockReset()
  orderSpy.mockReset()
  orderSpy.mockResolvedValueOnce({
    data: [
      {
        id: 'b1',
        gift_rounds: { id: 'r2', open_at: '2026-12-25T03:25:00Z' },
        kind: 'manito',
        box_color: 'red',
        ribbon_color: 'gold',
        stickers: [],
        faces: { front: 'draw.png' },
        opened_at: null,
      },
      {
        id: 'b2',
        gift_rounds: { id: 'r1', open_at: '2026-06-01T03:25:00Z' },
        kind: 'designated',
        box_color: 'green',
        ribbon_color: 'silver',
        stickers: [],
        faces: {},
        opened_at: '2026-12-25T04:00:00Z',
      },
    ],
    error: null,
  })
  const boxes = await fetchReceivedGifts('g1', 'me')
  expect(selectSpy).toHaveBeenCalledWith('gift_boxes', 'id, kind, box_color, ribbon_color, stickers, faces, opened_at, gift_rounds(id, open_at)')
  expect(eqSpy.mock.calls).toEqual([['group_id', 'g1'], ['recipient_id', 'me']])
  expect(orderSpy).toHaveBeenCalledWith('id')
  expect(boxes).toEqual([
    {
      id: 'b1',
      round: { id: 'r2', openAt: new Date('2026-12-25T03:25:00Z') },
      kind: 'manito',
      boxColor: 'red',
      ribbonColor: 'gold',
      stickers: [],
      face: 'draw.png',
      openedAt: null,
    },
    {
      id: 'b2',
      round: { id: 'r1', openAt: new Date('2026-06-01T03:25:00Z') },
      kind: 'designated',
      boxColor: 'green',
      ribbonColor: 'silver',
      stickers: [],
      face: null,
      openedAt: '2026-12-25T04:00:00Z',
    },
  ])
})

test('openGift caches resolved gifts, deduplicates concurrent calls, skips caching errors, and clears on forgetScreens', async () => {
  forgetScreens()
  rpcSpy.mockReset()
  let resolveRpc: (v: unknown) => void = () => {}
  rpcSpy.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveRpc = resolve
      }),
  )
  const p1 = openGift('box-cache')
  const p2 = openGift('box-cache')
  resolveRpc({
    data: {
      box_id: 'box-cache',
      kind: 'manito',
      opened_at: '2026-12-25T04:00:00Z',
      sender: { nickname: '산타', avatar_path: null },
      letter: '안녕',
      photo_paths: [],
      youtube_id: null,
    },
    error: null,
  })
  const [g1, g2] = await Promise.all([p1, p2])
  expect(g1).toEqual(g2)
  expect(cachedOpenedGift('box-cache')).toEqual(g1)
  await openGift('box-cache')
  expect(rpcSpy).toHaveBeenCalledTimes(1)

  forgetScreens()
  expect(cachedOpenedGift('box-cache')).toBeUndefined()

  rpcSpy.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'not_opened_yet' } })
  await expect(openGift('box-fail')).rejects.toMatchObject({ message: 'not_opened_yet' })
  expect(cachedOpenedGift('box-fail')).toBeUndefined()
})

test('signGiftPhotos reuses cached signed URLs, only signs missing paths, and clears on forgetScreens', async () => {
  forgetScreens()
  createSignedUrls.mockReset()
  createSignedUrls.mockResolvedValueOnce({
    data: [{ path: 'u/a.jpg', signedUrl: 'https://cdn.test/a.jpg?tok=1' }],
    error: null,
  })
  const first = await signGiftPhotos(['u/a.jpg'])
  expect(first.get('u/a.jpg')).toBe('https://cdn.test/a.jpg?tok=1')
  expect(cachedGiftPhotos(['u/a.jpg'])?.get('u/a.jpg')).toBe('https://cdn.test/a.jpg?tok=1')

  createSignedUrls.mockResolvedValueOnce({
    data: [{ path: 'u/b.jpg', signedUrl: 'https://cdn.test/b.jpg?tok=2' }],
    error: null,
  })
  const both = await signGiftPhotos(['u/a.jpg', 'u/b.jpg'])
  expect(createSignedUrls).toHaveBeenLastCalledWith(['u/b.jpg'], 3600)
  expect(both.get('u/a.jpg')).toBe('https://cdn.test/a.jpg?tok=1')
  expect(both.get('u/b.jpg')).toBe('https://cdn.test/b.jpg?tok=2')

  forgetScreens()
  expect(cachedGiftPhotos(['u/a.jpg'])).toBeNull()
})

test('fetchReply caches reply state, sendReply updates the cache, and forgetScreens clears it', async () => {
  forgetScreens()
  maybeSingleSpy.mockReset()
  insert.mockReset()
  maybeSingleSpy.mockResolvedValueOnce({ data: null, error: null })
  expect(await fetchReply('box-r')).toBeNull()
  expect(cachedReply('box-r')).toBeNull()
  expect(await fetchReply('box-r')).toBeNull()
  expect(maybeSingleSpy).toHaveBeenCalledTimes(1)

  insert.mockResolvedValueOnce({ error: null })
  await sendReply('box-r', '  고마워요!  ')
  expect(cachedReply('box-r')).toBe('고마워요!')
  expect(await fetchReply('box-r')).toBe('고마워요!')
  expect(maybeSingleSpy).toHaveBeenCalledTimes(1)

  forgetScreens()
  expect(cachedReply('box-r')).toBeUndefined()
})
