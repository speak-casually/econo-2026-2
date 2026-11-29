import { expect, test } from 'vitest'
import { kakaoConsentUrl, notifyPromptTiming, validateEmail } from './notify'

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
