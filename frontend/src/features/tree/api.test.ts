import { beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { likeCard, report, unlikeCard } from './api'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn() } }))

const result = vi.fn()
const insert = vi.fn()
// Every builder step returns the same chain; awaiting it resolves to the next queued result.
const chain = { insert, delete: () => chain, eq: () => chain, select: () => chain, then: (f: (v: unknown) => unknown) => f(result()) }

beforeEach(() => {
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  insert.mockReturnValue(chain)
})

test('likeCard tells whether this press added the like', async () => {
  result.mockReturnValueOnce({ error: null })
  expect(await likeCard('c1')).toBe(true)
  result.mockReturnValueOnce({ error: { code: '23505', message: 'dup' } })
  expect(await likeCard('c1')).toBe(false)
})

test('unlikeCard tells whether a like row was deleted', async () => {
  result.mockReturnValueOnce({ data: [{ card_id: 'c1' }], error: null })
  expect(await unlikeCard('c1', 'u1')).toBe(true)
  result.mockReturnValueOnce({ data: [], error: null })
  expect(await unlikeCard('c1', 'u1')).toBe(false)
})

test('report sends the reason and names each known rejection', async () => {
  result.mockReturnValueOnce({ error: null })
  expect(await report('card', 'c1', 'spam')).toBe('ok')
  expect(insert).toHaveBeenLastCalledWith({ target_type: 'card', target_id: 'c1', reason: 'spam' })
  result.mockReturnValueOnce({ error: { code: '23505', message: 'dup' } })
  expect(await report('card', 'c1', 'spam')).toBe('already')
  result.mockReturnValueOnce({ error: { code: 'P0001', message: 'target_not_found' } })
  expect(await report('card', 'c1', 'spam')).toBe('missing')
  result.mockReturnValueOnce({ error: { code: 'P0001', message: 'rate_limited' } })
  expect(await report('card', 'c1', 'spam')).toBe('rate_limited')
  result.mockReturnValueOnce({ error: { code: '42501', message: 'denied' } })
  await expect(report('card', 'c1', 'spam')).rejects.toMatchObject({ code: '42501' })
})
