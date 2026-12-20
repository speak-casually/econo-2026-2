import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { normalizeContactTarget } from '../features/notify/notify'
import { ContactSetupView, type ContactSetupViewProps } from './ContactSetupPage'

const NOW = new Date('2026-12-21T00:00:00+09:00').getTime()
const noop = () => {}

const baseProps = (over: Partial<ContactSetupViewProps> = {}): ContactSetupViewProps => ({
  openAtLabel: '12/25 12:25',
  channel: 'sms',
  target: '',
  agreed: false,
  step: { kind: 'enter', sending: false },
  note: null,
  now: NOW,
  onChannelChange: noop,
  onTargetChange: noop,
  onAgreedChange: noop,
  onCodeChange: noop,
  onRequestCode: noop,
  onVerifyCode: noop,
  ...over,
})

const renderView = (over: Partial<ContactSetupViewProps> = {}) =>
  renderToStaticMarkup(<ContactSetupView {...baseProps(over)} />)

const buttonTag = (html: string, label: string): string => {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = html.match(new RegExp(`<button[^>]*>${escaped}</button>`))
  if (!match) throw new Error(`button not found: ${label}`)
  return match[0]
}

test('normalizeContactTarget strips phone hyphens and rejects invalid numbers', () => {
  expect(normalizeContactTarget('sms', '010-1234-5678')).toBe('01012345678')
  expect(normalizeContactTarget('sms', '010 9876 5432')).toBe('01098765432')
  expect(normalizeContactTarget('sms', '010-123-4567')).toBeNull()
  expect(normalizeContactTarget('sms', '02-1234-5678')).toBeNull()
  expect(normalizeContactTarget('sms', '010-123')).toBeNull()
})

test('normalizeContactTarget trims and lowercases valid emails and rejects invalid ones', () => {
  expect(normalizeContactTarget('email', '  Santa.Claus@Example.COM  ')).toBe('santa.claus@example.com')
  expect(normalizeContactTarget('email', 'not-an-email')).toBeNull()
  expect(normalizeContactTarget('email', 'a@b')).toBeNull()
})

test('ContactSetupView renders step badge, channel toggle, and gates send on valid target and consent', () => {
  const emptyHtml = renderView()
  expect(emptyHtml).toContain('2 / 2 단계')
  expect(emptyHtml).toContain('전화번호 (문자)')
  expect(emptyHtml).toContain('이메일')
  expect(buttonTag(emptyHtml, '전화번호 (문자)')).toContain('aria-pressed="true"')
  expect(buttonTag(emptyHtml, '이메일')).toContain('aria-pressed="false"')
  expect(buttonTag(emptyHtml, '인증번호 받기')).toContain('disabled=""')

  const validNoConsent = renderView({ target: '010-1234-5678', agreed: false })
  expect(buttonTag(validNoConsent, '인증번호 받기')).toContain('disabled=""')

  const tenDigitsWithConsent = renderView({ target: '010-123-4567', agreed: true })
  expect(buttonTag(tenDigitsWithConsent, '인증번호 받기')).toContain('disabled=""')
  expect(tenDigitsWithConsent).toContain('휴대폰 번호를 확인해 주세요')

  const invalidWithConsent = renderView({ target: '02-123-4567', agreed: true })
  expect(buttonTag(invalidWithConsent, '인증번호 받기')).toContain('disabled=""')
  expect(invalidWithConsent).toContain('휴대폰 번호를 확인해 주세요')

  const ready = renderView({ target: '010-1234-5678', agreed: true })
  expect(buttonTag(ready, '인증번호 받기')).not.toContain('disabled=""')
})

test('ContactSetupView hides top submit in code step and gates verification on 6 unexpired digits', () => {
  const future = new Date(NOW + 125_000)
  const shortCode = renderView({
    target: '010-1234-5678',
    agreed: true,
    step: { kind: 'code', channel: 'sms', target: '01012345678', expiresAt: future, code: '12345', busy: 'idle' },
  })
  expect(shortCode).not.toContain('인증번호 받기')
  expect(shortCode.match(/다시 받기/g)).toHaveLength(1)
  expect(shortCode).toContain('010-****-5678(으)로 보낸 6자리를 입력해 주세요')
  expect(shortCode).toContain('남은 시간 2:05')
  expect(buttonTag(shortCode, '다시 받기')).not.toContain('disabled=""')
  expect(buttonTag(shortCode, '인증하고 시작하기')).toContain('disabled=""')

  const readyCode = renderView({
    target: '010-1234-5678',
    agreed: true,
    step: { kind: 'code', channel: 'sms', target: '01012345678', expiresAt: future, code: '123456', busy: 'idle' },
  })
  expect(buttonTag(readyCode, '인증하고 시작하기')).not.toContain('disabled=""')

  const expiredCode = renderView({
    target: '010-1234-5678',
    agreed: true,
    step: {
      kind: 'code',
      channel: 'sms',
      target: '01012345678',
      expiresAt: new Date(NOW - 1000),
      code: '123456',
      busy: 'idle',
    },
  })
  expect(expiredCode).toContain('인증번호가 만료됐어요')
  expect(buttonTag(expiredCode, '인증하고 시작하기')).toContain('disabled=""')
})

test('ContactSetupView renders alert notice and never offers a skip or later bypass', () => {
  const normal = renderView({ note: null })
  expect(normal).not.toContain('나중에 하기')
  expect(normal).not.toContain('건너뛰기')
  expect(normal).not.toContain('role="alert"')

  const errored = renderView({ note: '인증번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요' })
  expect(errored).not.toContain('나중에 하기')
  expect(errored).not.toContain('건너뛰기')
  expect(errored).toContain('role="alert"')
  expect(errored).toContain('인증번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요')
})
