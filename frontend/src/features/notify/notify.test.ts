import { afterEach, expect, test, vi } from 'vitest'
import {
  channelSaveFailure,
  finishKakaoConsent,
  kakaoConsentUrl,
  notifyFallback,
  notifyPromptTiming,
  notifyRow,
  requiredSheetSkips,
  validateEmail,
} from './notify'

afterEach(() => {
  vi.unstubAllGlobals()
})

const memoryStorage = (entries: Record<string, string>) => ({
  getItem: (key: string) => entries[key] ?? null,
  removeItem: (key: string) => void delete entries[key],
})

test('with no channel before open time, a first save asks after saving and a later save asks before', () => {
  expect(notifyPromptTiming({ channel: null, beforeOpen: true, hasSaved: false })).toBe('after_save')
  expect(notifyPromptTiming({ channel: null, beforeOpen: true, hasSaved: true })).toBe('before_save')
})

test('a saved channel or a passed open time never asks', () => {
  expect(notifyPromptTiming({ channel: 'email', beforeOpen: true, hasSaved: false })).toBeNull()
  expect(notifyPromptTiming({ channel: 'kakao', beforeOpen: true, hasSaved: true })).toBeNull()
  expect(notifyPromptTiming({ channel: null, beforeOpen: false, hasSaved: false })).toBeNull()
  expect(notifyPromptTiming({ channel: null, beforeOpen: false, hasSaved: true })).toBeNull()
})

test('an address with surrounding spaces passes once trimmed', () => {
  expect(validateEmail(' a@b.co ')).toBeNull()
})

test('an address without a dotted domain, with a space, or empty is invalid', () => {
  expect(validateEmail('a@b')).toBe('invalid')
  expect(validateEmail('a b@c.d')).toBe('invalid')
  expect(validateEmail('')).toBe('invalid')
  expect(validateEmail('   ')).toBe('invalid')
  expect(validateEmail('a@@b.co')).toBe('invalid')
})

test('254 characters is the longest valid address', () => {
  const at = (length: number) => 'a'.repeat(length - '@b.co'.length) + '@b.co'
  expect(validateEmail(at(254))).toBeNull()
  expect(validateEmail(at(255))).toBe('invalid')
})

test('the consent URL asks Kakao for talk_message only and comes back to the consent route', () => {
  const url = new URL(kakaoConsentUrl({ restKey: 'rest-key', origin: 'https://gift.example', state: 's 1' }))
  expect(url.origin + url.pathname).toBe('https://kauth.kakao.com/oauth/authorize')
  expect(url.searchParams.get('client_id')).toBe('rest-key')
  expect(url.searchParams.get('response_type')).toBe('code')
  expect(url.searchParams.get('scope')).toBe('talk_message')
  expect(url.searchParams.get('state')).toBe('s 1')
  expect(url.searchParams.get('redirect_uri')).toBe('https://gift.example/auth/kakao-consent')
  expect(url.search).toContain('redirect_uri=https%3A%2F%2Fgift.example%2Fauth%2Fkakao-consent')
})

test('the my page shows the saved channel, or that none is picked yet', () => {
  expect(notifyRow({ channel: 'kakao', email: null }, 'gifting')?.value).toBe('카카오톡')
  expect(notifyRow({ channel: 'email', email: 'a@b.co' }, 'gifting')?.value).toBe('이메일 · a@b.co')
  expect(notifyRow({ channel: null, email: null }, 'gifting')?.value).toBe('아직 고르지 않았어요')
})

test('the channel can change until open time and not after', () => {
  expect(notifyRow({ channel: 'email', email: 'a@b.co' }, 'gifting')?.canChange).toBe(true)
  expect(notifyRow({ channel: null, email: null }, 'waiting')?.canChange).toBe(true)
  expect(notifyRow({ channel: 'kakao', email: null }, 'opened')).toEqual({ value: '카카오톡', canChange: false })
})

test('the my page hides the notify row while the backend has nowhere to save a channel', () => {
  expect(notifyRow(null, 'gifting')).toBeNull()
})

test('no channel, or Kakao without message consent, shows the banner with the calendar button', () => {
  expect(notifyFallback({ channel: null, email: null }, false)).toBe('banner')
  expect(notifyFallback({ channel: 'kakao', email: null }, false)).toBe('banner')
})

test('a ready channel shows nothing, and missing BE-01 columns show the calendar button alone', () => {
  expect(notifyFallback({ channel: 'kakao', email: null }, true)).toBeNull()
  expect(notifyFallback({ channel: 'email', email: 'a@b.co' }, false)).toBeNull()
  expect(notifyFallback(null, false)).toBe('calendar')
})

test('a stored trip without reopen, or with a null one, still reopens the sheet with its returnState', async () => {
  const store = new Map<string, string>()
  vi.stubGlobal('location', { origin: 'https://x' })
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  })
  try {
    store.set('kakaoConsent', JSON.stringify({ state: 's', returnTo: '/me', returnState: { draft: 1 } }))
    expect(await finishKakaoConsent('?state=s', 'https://x')).toEqual({
      to: '/me',
      reopen: { returnState: { draft: 1 }, consent: 'retry' },
      fromSheet: true,
    })
    store.set('kakaoConsent', JSON.stringify({ state: 's', returnTo: '/me', reopen: null }))
    expect((await finishKakaoConsent('?state=s', 'https://x')).reopen).toEqual({ returnState: undefined, consent: 'retry' })
  } finally {
    vi.unstubAllGlobals()
  }
})

test('only a raised P0001 names a save failure; another error with the same message is a plain failure', () => {
  expect(channelSaveFailure({ code: 'P0001', message: 'invalid_email' })).toBe('invalid_email')
  expect(channelSaveFailure({ code: 'P0001', message: 'deadline_passed' })).toBe('deadline_passed')
  expect(channelSaveFailure({ code: 'XX000', message: 'invalid_email' })).toBe('failed')
  expect(channelSaveFailure(new Error('kakao_not_ready'))).toBe('failed')
})

test('a consent callback with no trip from the sheet does not reopen it', async () => {
  vi.stubGlobal('sessionStorage', memoryStorage({}))
  const result = await finishKakaoConsent('?code=c&state=s', 'https://gift.example')
  expect(result.fromSheet).toBe(false)
  expect(result.to).toBe('/')
})

test('a trip whose state does not match reopens the sheet with retry', async () => {
  vi.stubGlobal('location', { origin: 'https://gift.example' })
  vi.stubGlobal(
    'sessionStorage',
    memoryStorage({ kakaoConsent: JSON.stringify({ state: 's', returnTo: '/cards/new', returnState: null }) }),
  )
  const result = await finishKakaoConsent('?code=c&state=other', 'https://gift.example')
  expect(result).toEqual({ fromSheet: true, reopen: { returnState: null, consent: 'retry' }, to: '/cards/new' })
})

test('the required sheet skips a saved channel and anything after open time', () => {
  const config = { deadlineAt: new Date('2026-12-24T00:00:00Z'), openAt: new Date('2026-12-25T03:25:00Z') }
  const before = new Date('2026-12-25T03:24:59Z')
  const after = new Date('2026-12-25T03:25:00Z')
  expect(requiredSheetSkips({ channel: null, email: null }, config, before)).toBe(false)
  expect(requiredSheetSkips({ channel: 'email', email: 'a@b.co' }, config, before)).toBe(true)
  expect(requiredSheetSkips({ channel: null, email: null }, config, after)).toBe(true)
})
