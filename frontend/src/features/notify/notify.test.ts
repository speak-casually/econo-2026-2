import { expect, test } from 'vitest'
import {
  contactFailure,
  contactPromptTiming,
  contactRow,
  isRegistered,
  maskEmail,
  maskPhone,
  notifyFallback,
  requiredSheetSkips,
  validateEmail,
  validatePhone,
} from './notify'

const none = { phone: null, email: null }

test('with no contact before open time, a first save asks after saving and a later save asks before', () => {
  expect(contactPromptTiming({ registered: false, beforeOpen: true, hasSaved: false })).toBe('after_save')
  expect(contactPromptTiming({ registered: false, beforeOpen: true, hasSaved: true })).toBe('before_save')
})

test('a registered contact or a passed open time never asks', () => {
  expect(contactPromptTiming({ registered: true, beforeOpen: true, hasSaved: false })).toBeNull()
  expect(contactPromptTiming({ registered: true, beforeOpen: true, hasSaved: true })).toBeNull()
  expect(contactPromptTiming({ registered: false, beforeOpen: false, hasSaved: false })).toBeNull()
})

test('a verified phone, a verified email, or both count as registered', () => {
  expect(isRegistered(none)).toBe(false)
  expect(isRegistered({ phone: '01012345678', email: null })).toBe(true)
  expect(isRegistered({ phone: null, email: 'a@b.co' })).toBe(true)
  expect(isRegistered({ phone: '01012345678', email: 'a@b.co' })).toBe(true)
})

test('a phone keeps its digits only when it is an 11-digit Korean mobile number', () => {
  expect(validatePhone('010-1234-5678')).toBe('01012345678')
  expect(validatePhone(' 011 1234 5678 ')).toBe('01112345678')
  expect(validatePhone('010-123-4567')).toBeNull()
  expect(validatePhone('011-123-4567')).toBeNull()
  expect(validatePhone('010-1234-56789')).toBeNull()
  expect(validatePhone('02-123-4567')).toBeNull()
  expect(validatePhone('0101234')).toBeNull()
  expect(validatePhone('')).toBeNull()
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

test('the my page masks the middle of a phone and all but two letters of an address', () => {
  expect(maskPhone('01012345678')).toBe('010-****-5678')
  expect(maskPhone('0111234567')).toBe('011-***-4567')
  expect(maskEmail('abcdef@gmail.com')).toBe('ab***@gmail.com')
  expect(maskEmail('ab@b.co')).toBe('a***@b.co')
})

test('the my page shows masked contacts, changeable until open time, and nothing without a settings row', () => {
  expect(contactRow({ phone: '01012345678', email: null }, 'gifting')).toEqual({
    phone: '010-****-5678',
    email: null,
    canChange: true,
  })
  expect(contactRow(none, 'opened')?.canChange).toBe(false)
  expect(contactRow(null, 'gifting')).toBeNull()
})

test('only someone with no contact gets the banner', () => {
  expect(notifyFallback(none)).toBe('banner')
  expect(notifyFallback({ phone: null, email: 'a@b.co' })).toBeNull()
  expect(notifyFallback(null)).toBeNull()
})

test('the server codes map to what the sheet says; an unknown one is a plain failure', () => {
  expect(contactFailure('otp_not_found')).toBe('otp_expired')
  expect(contactFailure('rate_limited_target')).toBe('rate_limited')
  expect(contactFailure('rate_limited_user')).toBe('limit_reached')
  expect(contactFailure('daily_cap_reached')).toBe('limit_reached')
  expect(contactFailure('last_contact')).toBe('last_contact')
  expect(contactFailure('boom')).toBe('failed')
  expect(contactFailure(null)).toBe('failed')
})

test('the required sheet skips someone registered and anything after open time', () => {
  const config = { deadlineAt: new Date('2026-12-24T00:00:00Z'), openAt: new Date('2026-12-25T03:25:00Z') }
  const before = new Date('2026-12-25T03:24:59Z')
  const after = new Date('2026-12-25T03:25:00Z')
  expect(requiredSheetSkips(none, config, before)).toBe(false)
  expect(requiredSheetSkips({ phone: '01012345678', email: null }, config, before)).toBe(true)
  expect(requiredSheetSkips(none, config, after)).toBe(true)
})
