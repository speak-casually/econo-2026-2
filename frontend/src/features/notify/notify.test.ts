import { afterEach, expect, test, vi } from 'vitest'
import {
  channelSaveFailure,
  finishKakaoConsent,
  kakaoConsentUrl,
  notifyPromptTiming,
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
  expect(result).toMatchObject({ fromSheet: true, outcome: 'retry', to: '/cards/new' })
})

test('the required sheet skips a saved channel and anything after open time', () => {
  const config = { deadlineAt: new Date('2026-12-24T00:00:00Z'), openAt: new Date('2026-12-25T03:25:00Z') }
  const before = new Date('2026-12-25T03:24:59Z')
  const after = new Date('2026-12-25T03:25:00Z')
  expect(requiredSheetSkips({ channel: null, email: null }, config, before)).toBe(false)
  expect(requiredSheetSkips({ channel: 'email', email: 'a@b.co' }, config, before)).toBe(true)
  expect(requiredSheetSkips({ channel: null, email: null }, config, after)).toBe(true)
})
