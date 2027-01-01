import { beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { askTossPush, tossPushSupported } from '../../lib/toss'
import { fetchNotifyFallback } from './notify'
import { fetchPush, turnOnPush } from './tossPush'

vi.mock('../../lib/toss', () => ({
  TOSS: true,
  askTossPush: vi.fn(),
  tossPushSupported: vi.fn(),
  tossAuthCode: async () => 'code',
}))

const row = vi.fn()
const invoke = vi.fn()
beforeEach(() => {
  vi.mocked(tossPushSupported).mockResolvedValue(true)
  // A new client on every read, so the getter is what to replace.
  vi.spyOn(supabase, 'functions', 'get').mockReturnValue({ invoke } as never)
  vi.spyOn(supabase, 'from').mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: row }) }) } as never)
})

test('the push is on with a row, off without one, and hidden where Toss cannot ask', async () => {
  row.mockResolvedValue({ data: { user_id: 'me' }, error: null })
  expect(await fetchPush('me')).toBe(true)
  expect(await fetchNotifyFallback('me')).toBeNull()

  row.mockResolvedValue({ data: null, error: null })
  expect(await fetchPush('me')).toBe(false)
  expect(await fetchNotifyFallback('me')).toBe('banner')

  vi.mocked(tossPushSupported).mockResolvedValue(false)
  expect(await fetchPush('me')).toBeNull()
  expect(await fetchNotifyFallback('me')).toBeNull()
})

test('only someone who agrees is registered, with a fresh code', async () => {
  invoke.mockResolvedValue({ data: { ok: true }, error: null })
  const agreed = vi.fn()
  vi.mocked(askTossPush).mockResolvedValue(false)
  expect(await turnOnPush(agreed)).toBe(false)
  expect(invoke).not.toHaveBeenCalled()
  expect(agreed).not.toHaveBeenCalled()

  vi.mocked(askTossPush).mockResolvedValue(true)
  expect(await turnOnPush(agreed)).toBe(true)
  expect(invoke).toHaveBeenCalledWith('toss-push-subscribe', { body: { code: 'code' } })
  expect(agreed).toHaveBeenCalledOnce()
})

test('a failed registration is an error, not a yes', async () => {
  vi.mocked(askTossPush).mockResolvedValue(true)
  invoke.mockResolvedValue({ data: null, error: new Error('down') })
  await expect(turnOnPush()).rejects.toThrow('down')
})
