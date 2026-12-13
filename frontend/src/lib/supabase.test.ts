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
