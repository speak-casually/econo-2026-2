import { expect, test, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('../../lib/supabase', () => ({ supabase: { functions: { invoke } } }))

const { lookupYoutube } = await import('./api')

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
