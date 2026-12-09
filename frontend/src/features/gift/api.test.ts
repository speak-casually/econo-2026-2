import { expect, test, vi } from 'vitest'

const invoke = vi.fn()
const maybeSingle = vi.fn()
const upload = vi.fn<(bucket: string, path: string) => Promise<{ error: null }>>(async () => ({ error: null }))
// Every query method gives back the same builder, so a call chain ends in whatever maybeSingle answers.
const query: Record<string, unknown> = { maybeSingle }
for (const method of ['select', 'eq', 'order']) query[method] = () => query
vi.mock('../../lib/supabase', () => ({
  supabase: {
    functions: { invoke },
    from: () => query,
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files/${bucket}/${path}` } }),
        upload: (path: string) => upload(bucket, path),
      }),
    },
  },
}))

const { fetchMyGift, giftFaceUrls, lookupYoutube, uploadGiftDrawing } = await import('./api')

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

test('a stored box is read with its size, faces, spot and layout fixed up, and old rows get the defaults', async () => {
  const outside = {
    group_id: 'g',
    kind: 'designated',
    recipient_id: 'r',
    box_color: 'white',
    ribbon_color: 'none',
    stickers: [],
    size_w: 120,
    size_d: 90,
    size_h: 150,
    faces: { front: 'u/f.png', side: 'u/x.png' },
    spot_x: 0.4,
    spot_y: 0.7,
  }
  maybeSingle.mockResolvedValueOnce({
    data: {
      box_id: 'b',
      letter: '편지',
      photo_paths: ['u/a.jpg'],
      youtube_id: null,
      letter_drawing_path: 'u/l.png',
      layout: { letter: { paper: 'snow', font: 'jua', size: 20, x: 0.3, y: 0.4, r: 0 }, photos: [{ paths: 7 }], record: null },
      gift_boxes: outside,
    },
    error: null,
  })
  const gift = await fetchMyGift('b', 'u')
  expect(gift?.box).toMatchObject({
    ribbon_color: 'none',
    size: { w: 120, d: 90, h: 150 },
    faces: { front: 'u/f.png' },
    spot: { x: 0.4, y: 0.7 },
    letter_drawing_path: 'u/l.png',
    layout: { letter: { paper: 'snow' }, photos: [], record: null },
  })

  maybeSingle.mockResolvedValueOnce({
    data: {
      box_id: 'b',
      letter: '편지',
      photo_paths: [],
      youtube_id: null,
      letter_drawing_path: null,
      layout: null,
      gift_boxes: { ...outside, faces: {}, spot_x: null, spot_y: null },
    },
    error: null,
  })
  expect((await fetchMyGift('b', 'u'))?.box).toMatchObject({ spot: null, layout: null, faces: {} })
})

test('face drawings are shown from the public gift-faces bucket', () => {
  expect(giftFaceUrls({ front: 'u/f.png', top: 'u/t.png' })).toEqual({
    front: 'https://files/gift-faces/u/f.png',
    top: 'https://files/gift-faces/u/t.png',
  })
})

test('a face drawing goes to the gift-faces root, the letter drawing under my folder in gift-photos', async () => {
  const png = new Blob()
  const face = await uploadGiftDrawing('me', 'front', png)
  const letter = await uploadGiftDrawing('me', 'letter', png)
  expect(face).toMatch(/^[0-9a-f-]{36}\.png$/)
  expect(letter).toMatch(/^me\/[0-9a-f-]{36}\.png$/)
  expect(upload.mock.calls).toEqual([
    ['gift-faces', face],
    ['gift-photos', letter],
  ])
})
