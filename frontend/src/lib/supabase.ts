import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { forgetScreens } from './screenData'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !anonKey) {
  throw new Error('VITE_SUPABASE_URL과 VITE_SUPABASE_ANON_KEY를 frontend/.env에 넣어 주세요.')
}

// A request a stalled connection never answers would leave its save locked forever; past these bounds it fails into the
// caller's error path. A 1 MB photo took 23 s to upload on DevTools' Slow 3G, so Storage gets the longer bound.
export const REQUEST_TIMEOUT_MS = 15_000
export const UPLOAD_TIMEOUT_MS = 60_000

// RPCs and functions that only read, though supabase-js sends them as POST. One missing here only costs a kept screen.
const READS = /(\/rpc\/(kakao_message_ready|get_invite)|\/functions\/v1\/youtube-meta)\b/

// Writes that leave the kept screens true: no screen keeps a report, a home visit or an inquiry, likeCard, unlikeCard,
// a card's save and delete, a comment and its like, openGift, sendReply and setOpenDate update their own caches directly, and the my page loads its inquiry dot again on every visit. draw_round runs inside the load of a group.
const KEEPS = /\/(rpc\/mark_home_visit|rpc\/open_gift|rpc\/draw_round|rpc\/set_open_date|rpc\/send_inquiry|rpc\/mark_inquiry_read|reports|card_likes|tree_cards|card_comments|comment_likes|gift_replies)\b/

// What I just changed must not show in its old form when I go back to a screen.
const changesData = (href: string, method = 'GET') =>
  /\/(rest|functions)\/v1\//.test(href) && !/^(GET|HEAD)$/i.test(method) && !READS.test(href) && !KEEPS.test(href)

// AbortSignal.timeout and AbortSignal.any are missing from older iOS Safari and in-app browsers.
export function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const href = input instanceof Request ? input.url : String(input)
  // auth-js retries a token refresh itself. Cut short here after the server already rotated the token, the retry
  // comes past the reuse interval, is refused, and signs the user out.
  if (href.includes('/auth/v1/')) return fetch(input, init)
  const ms = href.includes('/storage/v1/object/') ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS
  // At the start too: a screen opened before the answer comes must not show the old form either.
  const changes = changesData(href, init?.method)
  if (changes) forgetScreens()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException(`no answer in ${ms} ms`, 'TimeoutError')), ms)
  const outer = init?.signal
  const forward = () => controller.abort(outer?.reason)
  if (outer?.aborted) forward()
  else outer?.addEventListener('abort', forward, { once: true })
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer)
    outer?.removeEventListener('abort', forward)
    if (changes) forgetScreens()
  })
}

export const supabase = createClient<Database>(url, anonKey, { global: { fetch: fetchWithTimeout } })
