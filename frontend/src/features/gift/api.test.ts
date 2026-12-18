import { expect, test, vi } from 'vitest'

const invoke = vi.fn()
const insert = vi.fn()
const boxesShowing = vi.fn()
const upload = vi.fn()
const remove = vi.fn()
vi.mock('../../lib/supabase', () => ({
  supabase: {
    functions: { invoke },
    from: () => ({ insert, select: () => ({ eq: () => ({ limit: boxesShowing }) }) }),
    storage: { from: () => ({ upload, remove }) },
  },
}))

const { lookupYoutube, removeGiftFace, reportGift, uploadGiftFace } = await import('./api')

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
