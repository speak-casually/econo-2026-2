import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { startPlazaLive } from './usePlazaLive'

vi.mock('../../lib/supabase', () => ({ supabase: { channel: vi.fn(), removeChannel: vi.fn() } }))

type Cb = () => void
let callbacks: Cb[]
let ons: unknown[][]
let doc: { visibilityState: string; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.useFakeTimers()
  callbacks = []
  ons = []
  const ch = {
    on: vi.fn((...args: unknown[]) => {
      ons.push(args)
      callbacks.push(args[2] as Cb)
      return ch
    }),
    subscribe: vi.fn(() => ch),
  }
  vi.mocked(supabase.channel).mockReturnValue(ch as never)
  vi.mocked(supabase.removeChannel).mockClear()
  doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() }
  vi.stubGlobal('document', doc)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('batches events within the delay into one refresh', () => {
  const refresh = vi.fn()
  startPlazaLive('g1', refresh)
  for (const t of [0, 50, 50]) {
    vi.advanceTimersByTime(t)
    callbacks[0]()
  }
  vi.advanceTimersByTime(299)
  expect(refresh).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(refresh).toHaveBeenCalledTimes(1)
})

test('subscribes without DELETE and filters by group', () => {
  startPlazaLive('g1', vi.fn())
  const opts = ons.map((a) => a[1] as { event: string; filter: string })
  expect(opts.some((o) => o.event === 'DELETE')).toBe(false)
  expect(opts.every((o) => o.filter === 'group_id=eq.g1')).toBe(true)
})

test('cleanup removes channel and listener and cancels pending refresh', () => {
  const refresh = vi.fn()
  const stop = startPlazaLive('g1', refresh)
  callbacks[0]()
  stop()
  expect(supabase.removeChannel).toHaveBeenCalledTimes(1)
  expect(doc.removeEventListener).toHaveBeenCalledWith('visibilitychange', doc.addEventListener.mock.calls[0][1])
  vi.advanceTimersByTime(1000)
  expect(refresh).not.toHaveBeenCalled()
})

test('a new group uses its own channel name', () => {
  startPlazaLive('g1', vi.fn())()
  startPlazaLive('g2', vi.fn())
  expect(supabase.channel).toHaveBeenLastCalledWith('plaza:g2')
})

test('refreshes once when the tab becomes visible', () => {
  const refresh = vi.fn()
  startPlazaLive('g1', refresh)
  const onVisible = doc.addEventListener.mock.calls[0][1] as Cb
  onVisible()
  expect(refresh).toHaveBeenCalledTimes(1)
  doc.visibilityState = 'hidden'
  onVisible()
  expect(refresh).toHaveBeenCalledTimes(1)
})
