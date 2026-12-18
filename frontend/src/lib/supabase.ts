import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !anonKey) {
  throw new Error('VITE_SUPABASE_URL과 VITE_SUPABASE_ANON_KEY를 frontend/.env에 넣어 주세요.')
}

// A request a stalled connection never answers would leave its save locked forever; past these bounds it fails into the
// caller's error path. A 1 MB photo took 23 s to upload on DevTools' Slow 3G, so Storage gets the longer bound.
export const REQUEST_TIMEOUT_MS = 15_000
export const UPLOAD_TIMEOUT_MS = 60_000

// AbortSignal.timeout and AbortSignal.any are missing from older iOS Safari and in-app browsers.
export function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const href = input instanceof Request ? input.url : String(input)
  // auth-js retries a token refresh itself. Cut short here after the server already rotated the token, the retry
  // comes past the reuse interval, is refused, and signs the user out.
  if (href.includes('/auth/v1/')) return fetch(input, init)
  const ms = href.includes('/storage/v1/object/') ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException(`no answer in ${ms} ms`, 'TimeoutError')), ms)
  const outer = init?.signal
  const forward = () => controller.abort(outer?.reason)
  if (outer?.aborted) forward()
  else outer?.addEventListener('abort', forward, { once: true })
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer)
    outer?.removeEventListener('abort', forward)
  })
}

export const supabase = createClient<Database>(url, anonKey, { global: { fetch: fetchWithTimeout } })
