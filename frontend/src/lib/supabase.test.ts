import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

test('Supabase env가 비면 변수 이름을 담은 에러를 던진다', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
  await expect(import('./supabase')).rejects.toThrow('VITE_SUPABASE_ANON_KEY')
})

// A fetch that never answers, as a stalled connection does, and rejects only when its signal aborts.
const stalled = (_input: RequestInfo | URL, init?: RequestInit) =>
  new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)))

test('a request that never answers fails after the bound, so the save that sent it can unlock', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(stalled))
  const { fetchWithTimeout, REQUEST_TIMEOUT_MS } = await import('./supabase')
  const rest = fetchWithTimeout('http://127.0.0.1:54321/rest/v1/profiles?id=eq.1', { method: 'PATCH' })
  const settled = vi.fn()
  rest.catch(settled)
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1)
  expect(settled).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await expect(rest).rejects.toMatchObject({ name: 'TimeoutError' })
  vi.useRealTimers()
})

test('a photo upload gets the longer bound', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(stalled))
  const { fetchWithTimeout, REQUEST_TIMEOUT_MS, UPLOAD_TIMEOUT_MS } = await import('./supabase')
  const upload = fetchWithTimeout('http://127.0.0.1:54321/storage/v1/object/gift-photos/u/p.jpg', { method: 'POST' })
  const settled = vi.fn()
  upload.catch(settled)
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
  expect(settled).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS - REQUEST_TIMEOUT_MS)
  await expect(upload).rejects.toMatchObject({ name: 'TimeoutError' })
  vi.useRealTimers()
})

test("the caller's own abort still cancels the request", async () => {
  vi.stubGlobal('fetch', vi.fn(stalled))
  const { fetchWithTimeout } = await import('./supabase')
  const caller = new AbortController()
  const request = fetchWithTimeout('http://127.0.0.1:54321/rest/v1/cards', { signal: caller.signal })
  caller.abort(new DOMException('left the page', 'AbortError'))
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
})

test('an auth request is left to auth-js, which retries a refresh itself', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(stalled))
  const { fetchWithTimeout, UPLOAD_TIMEOUT_MS } = await import('./supabase')
  const refresh = fetchWithTimeout('http://127.0.0.1:54321/auth/v1/token?grant_type=refresh_token', { method: 'POST' })
  const settled = vi.fn()
  refresh.catch(settled)
  await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS * 2)
  expect(settled).not.toHaveBeenCalled()
  vi.useRealTimers()
})

test('a write forgets the kept screens, whether or not it succeeds; a read keeps them', async () => {
  const answer = vi.fn(async () => new Response('{}'))
  vi.stubGlobal('fetch', answer)
  const { fetchWithTimeout } = await import('./supabase')
  const { keptScreens } = await import('./screenData')
  const api = 'http://127.0.0.1:54321'
  const keeps = async (path: string, method?: string) => {
    keptScreens().set('me', { data: 1, at: 0 })
    await fetchWithTimeout(api + path, { method }).catch(() => {})
    return keptScreens().has('me')
  }
  expect(await keeps('/rest/v1/groups?select=id')).toBe(true)
  expect(await keeps('/rest/v1/tree_cards', 'HEAD')).toBe(true)
  expect(await keeps('/rest/v1/rpc/kakao_message_ready', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/rpc/mark_home_visit', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/rpc/open_gift', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/rpc/send_inquiry', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/rpc/mark_inquiry_read', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/gift_replies', 'POST')).toBe(true)
  expect(await keeps('/functions/v1/youtube-meta', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/card_likes', 'POST')).toBe(true)
  expect(await keeps('/rest/v1/tree_cards?id=eq.1', 'PATCH')).toBe(true)
  expect(await keeps('/rest/v1/rpc/place_gift', 'POST')).toBe(false)
  expect(await keeps('/rest/v1/profiles?id=eq.1', 'PATCH')).toBe(false)
  expect(await keeps('/functions/v1/connect-kakao-message', 'POST')).toBe(false)
  answer.mockRejectedValueOnce(new Error('offline'))
  expect(await keeps('/rest/v1/rpc/place_gift', 'POST')).toBe(false)

  // Forgotten from the start of the write, not only once it is answered.
  keptScreens().set('me', { data: 1, at: 0 })
  const write = fetchWithTimeout(api + '/rest/v1/profiles', { method: 'POST' })
  expect(keptScreens().has('me')).toBe(false)
  await write

  // A load that started before the write writes into the map it started with.
  const before = keptScreens()
  await fetchWithTimeout(api + '/rest/v1/rpc/delete_gift', { method: 'POST' })
  before.set('me', { data: 'old', at: 0 })
  expect(keptScreens().has('me')).toBe(false)
})
