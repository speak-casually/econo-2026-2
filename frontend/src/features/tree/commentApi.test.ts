import { beforeEach, expect, test, vi } from 'vitest'
import { forgetScreens, keptScreens } from '../../lib/screenData'
import { supabase } from '../../lib/supabase'
import { addComment, commentsKey, deleteComment, setCommentLike, type Comment } from './commentApi'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn() } }))

const result = vi.fn()
const insert = vi.fn(() => chain)
const chain: Record<string, unknown> = {
  insert,
  delete: () => chain,
  eq: () => chain,
  select: () => chain,
  single: () => chain,
  then: (f: (v: unknown) => unknown) => f(result()),
}

const first: Comment = { id: 'k1', userId: 'u2', body: '첫 댓글', likeCount: 2, liked: false, hidden: false, createdAt: new Date(0), author: { nickname: '산타', avatarPath: null } }
const row = { id: 'k2', user_id: 'u1', body: '새 댓글', like_count: 0, hidden: false, created_at: '2026-12-30T00:00:00Z', profiles: { nickname: '루돌프', avatar_path: null }, comment_likes: [] }
const shown = () => keptScreens().get(commentsKey('c1'))!.data as Comment[]
const counts = () => (keptScreens().get('cards:house')!.data as { cards: { id: string; commentCount: number }[] }).cards.map((c) => c.commentCount)

beforeEach(() => {
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  result.mockReset()
  forgetScreens()
  keptScreens().set(commentsKey('c1'), { data: [first], at: Date.now() })
  keptScreens().set('cards:house', { data: { cards: [{ id: 'c1', commentCount: 1 }, { id: 'c2', commentCount: 5 }] }, at: Date.now() })
})

test('a comment shows first and on its card’s count, and a refused one changes neither', async () => {
  result.mockReturnValueOnce({ data: row, error: null })
  await addComment('c1', ' 새 댓글 ')
  expect(insert).toHaveBeenLastCalledWith({ card_id: 'c1', body: '새 댓글' })
  expect(shown().map((c) => c.body)).toEqual(['새 댓글', '첫 댓글'])
  expect(counts()).toEqual([2, 5])

  result.mockReturnValueOnce({ data: null, error: { code: 'P0001', message: 'banned_word' } })
  await expect(addComment('c1', '나쁜말')).rejects.toMatchObject({ message: 'banned_word' })
  expect(shown()).toHaveLength(2)
  expect(counts()).toEqual([2, 5])
})

test('deleting takes the comment off the list and the count; one deleted elsewhere or hidden was not counted', async () => {
  result.mockReturnValueOnce({ data: [{ id: 'k1' }], error: null })
  await deleteComment('c1', first)
  expect(shown()).toEqual([])
  expect(counts()).toEqual([0, 5])
  result.mockReturnValueOnce({ data: [], error: null })
  await deleteComment('c1', first)
  result.mockReturnValueOnce({ data: [{ id: 'k3' }], error: null })
  await deleteComment('c1', { ...first, id: 'k3', hidden: true })
  expect(counts()).toEqual([0, 5])
})

test('a comment like shows from the tap, and goes back only when the server refuses it', async () => {
  const like = () => shown().map((c) => [c.liked, c.likeCount])
  result.mockReturnValueOnce({ error: null })
  const sending = setCommentLike('c1', first, 'u1', true)
  expect(like()).toEqual([[true, 3]])
  await sending
  expect(like()).toEqual([[true, 3]])
  result.mockReturnValueOnce({ error: { code: '42501', message: 'denied' } })
  await expect(setCommentLike('c1', shown()[0], 'u1', false)).rejects.toMatchObject({ code: '42501' })
  expect(like()).toEqual([[true, 3]])
  // Already liked in another tab: that is what was wanted.
  keptScreens().set(commentsKey('c1'), { data: [first], at: Date.now() })
  result.mockReturnValueOnce({ error: { code: '23505', message: 'dup' } })
  await setCommentLike('c1', first, 'u1', true)
  expect(like()).toEqual([[true, 3]])
})
