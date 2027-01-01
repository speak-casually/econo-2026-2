import { FunctionsHttpError } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import { raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { countChars } from '../../lib/text'
import { phaseAt, type AppConfig, type Phase } from '../../lib/time'
import { TOSS } from '../../lib/toss'
import { fetchPush } from './tossPush'

// Where the 12/25 notice goes: a text, a mail, or both.
export type ContactChannel = 'sms' | 'email'

// BE-01 stores a phone or an email only once it is verified, so a value here is one the notice can reach.
export type NotifySettings = { phone: string | null; email: string | null }

export const isRegistered = (settings: NotifySettings): boolean => settings.phone !== null || settings.email !== null

export type NotifyPrompt = 'before_save' | 'after_save' | null

export function contactPromptTiming({
  registered,
  beforeOpen,
  hasSaved,
}: {
  registered: boolean
  beforeOpen: boolean
  hasSaved: boolean
}): NotifyPrompt {
  if (registered || !beforeOpen) return null
  return hasSaved ? 'before_save' : 'after_save'
}

// The prompt for a card or gift editor. settings is null when I have no settings row yet (no profile).
export const notifyPrompt = (settings: NotifySettings | null, config: AppConfig, hasSaved: boolean): NotifyPrompt =>
  settings &&
  contactPromptTiming({ registered: isRegistered(settings), beforeOpen: phaseAt(config.openAt, new Date()) !== 'opened', hasSaved })

export const EMAIL_MAX = 254

// The same pattern as BE-01's check on user_settings.email.
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function validateEmail(raw: string): 'invalid' | null {
  const email = raw.trim()
  return countChars(email) <= EMAIL_MAX && EMAIL_PATTERN.test(email) ? null : 'invalid'
}

export const EMAIL_INVALID_MESSAGE = '이메일 주소를 확인해 주세요'

// A 11-digit Korean mobile number as BE-01 stores it, digits only; null when it is not one.
export function validatePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  return /^01[016789]\d{8}$/.test(digits) ? digits : null
}

export function normalizeContactTarget(channel: ContactChannel, raw: string): string | null {
  if (channel === 'sms') return validatePhone(raw)
  return validateEmail(raw) ? null : raw.trim().toLowerCase()
}

export const maskPhone = (phone: string): string =>
  `${phone.slice(0, 3)}-${'*'.repeat(phone.length - 7)}-${phone.slice(-4)}`

export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  const local = email.slice(0, at)
  return `${local.slice(0, local.length > 2 ? 2 : 1)}***${email.slice(at)}`
}

export async function fetchNotifySettings(userId: string): Promise<NotifySettings | null> {
  const { data, error } = await supabase
    .from('user_settings')
    .select('phone, phone_verified_at, email, email_verified_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data && { phone: data.phone_verified_at ? data.phone : null, email: data.email_verified_at ? data.email : null }
}

// FE-18: the required sheet asks only while nothing is registered and the boxes have not opened.
export const requiredSheetSkips = (settings: NotifySettings, config: Pick<AppConfig, 'openAt'>, now: Date): boolean =>
  isRegistered(settings) || phaseAt(config.openAt, now) === 'opened'

// What a home shows for the 12/25 notice: a banner asking someone with nowhere to receive it for a contact, or nothing.
export type NotifyFallback = 'banner' | null

export const notifyFallback = (settings: NotifySettings | null): NotifyFallback =>
  settings && !isRegistered(settings) ? 'banner' : null

export async function fetchNotifyFallback(userId: string): Promise<NotifyFallback> {
  // Toss asks for its push instead of a contact.
  if (TOSS) return (await fetchPush(userId)) === false ? 'banner' : null
  return notifyFallback(await fetchNotifySettings(userId))
}

export type ContactFailure =
  | 'invalid_phone'
  | 'invalid_email'
  | 'otp_mismatch'
  | 'otp_expired'
  | 'otp_too_many_attempts'
  | 'rate_limited'
  | 'limit_reached'
  | 'last_contact'
  | 'deadline_passed'
  | 'profile_required'
  | 'failed'

export const CONTACT_FAILURE_MESSAGE: Record<ContactFailure, string> = {
  invalid_phone: '휴대폰 번호를 확인해 주세요',
  invalid_email: EMAIL_INVALID_MESSAGE,
  otp_mismatch: '인증번호가 맞지 않아요',
  otp_expired: '인증번호가 만료됐어요. 다시 받아 주세요',
  otp_too_many_attempts: '여러 번 틀렸어요. 인증번호를 다시 받아 주세요',
  rate_limited: '잠시 후 다시 시도해 주세요',
  // A daily cap (this account, or the service for the channel): waiting a little does not help.
  limit_reached: '인증번호 요청 한도를 넘었어요. 관리자에게 문의해 주세요',
  last_contact: '마지막 연락처는 지울 수 없어요. 다른 연락처를 먼저 등록해 주세요',
  deadline_passed: '개봉 시각이 지나 바꿀 수 없어요',
  profile_required: '프로필을 먼저 만들어 주세요',
  failed: '인증번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요',
}

// The codes BE-01's request-contact-code, verify_contact and clear_contact answer with.
const FAILURE_OF = new Map<unknown, ContactFailure>([
  ['invalid_phone', 'invalid_phone'],
  ['invalid_email', 'invalid_email'],
  ['otp_mismatch', 'otp_mismatch'],
  ['otp_expired', 'otp_expired'],
  ['otp_not_found', 'otp_expired'],
  ['otp_too_many_attempts', 'otp_too_many_attempts'],
  ['rate_limited_target', 'rate_limited'],
  ['rate_limited_user', 'limit_reached'],
  ['daily_cap_reached', 'limit_reached'],
  ['last_contact', 'last_contact'],
  ['deadline_passed', 'deadline_passed'],
  ['profile_required', 'profile_required'],
])

export const contactFailure = (code: unknown): ContactFailure => FAILURE_OF.get(code) ?? 'failed'

// Sends a 6-digit code to target. Resolves to when the code expires.
export async function requestContactCode(channel: ContactChannel, target: string): Promise<Date> {
  const { data, error } = await supabase.functions.invoke<{ expires_at: string }>('request-contact-code', {
    body: { channel, target },
  })
  if (!error && data) return new Date(data.expires_at)
  console.error('request-contact-code failed', error)
  const body: unknown = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null
  throw contactFailure(typeof body === 'object' && body !== null && 'error' in body ? body.error : null)
}

// null once the code checks out: the contact is then saved.
export async function verifyContact(channel: ContactChannel, code: string): Promise<ContactFailure | null> {
  const { data, error } = await supabase.rpc('verify_contact', { p_channel: channel, p_code: code })
  if (error) {
    console.error('verify_contact failed', error)
    return contactFailure(raisedMessage(error))
  }
  return data === 'verified' ? null : contactFailure(data)
}

// The server keeps the last contact (last_contact): someone registered stays registered.
export async function clearContact(channel: ContactChannel): Promise<ContactFailure | null> {
  const { error } = await supabase.rpc('clear_contact', { p_channel: channel })
  if (!error) return null
  console.error('clear_contact failed', error)
  return contactFailure(raisedMessage(error))
}

export async function hasSentGift(userId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('gift_box_contents')
    .select('box_id', { count: 'exact', head: true })
    .eq('sender_id', userId)
  if (error) throw error
  return (count ?? 0) > 0
}

// change: opened from the my page, so it opens even when something is registered, and then it closes like any
// sheet. channel: the contact to add or replace, skipping the choice of one.
export type NotifySheetRequest = { change?: boolean; channel?: ContactChannel }

// Shows the sheet over whatever screen is up and resolves when it closes: true when the caller may go on (a
// contact is registered, or asking no longer applies), false when the sheet sent the user elsewhere or was closed.
export type OpenNotifySheet = (request?: NotifySheetRequest) => Promise<boolean>

// closes counts closed sheets, so a screen that shows the contacts knows when to read them again. checkedFor: the
// user whose sign-in contact check is over (the sheet closed, or was never needed), so the guide does not open under it.
export const NotifySheetContext = createContext<{ open: OpenNotifySheet; closes: number; checkedFor: string | null } | null>(null)

function useNotifySheetContext() {
  const sheet = useContext(NotifySheetContext)
  if (!sheet) throw new Error('useNotifySheet outside <NotifySheetProvider>')
  return sheet
}

export const useNotifySheet = (): OpenNotifySheet => useNotifySheetContext().open

export const useNotifySheetCloses = (): number => useNotifySheetContext().closes

export const useContactCheckedFor = (): string | null => useNotifySheetContext().checkedFor

// The my page's 12/25 rows, masked. null hides them when I have no settings row. Open time locks them.
export function contactRow(
  settings: NotifySettings | null,
  phase: Phase,
): { phone: string | null; email: string | null; canChange: boolean } | null {
  if (!settings) return null
  return {
    phone: settings.phone && maskPhone(settings.phone),
    email: settings.email && maskEmail(settings.email),
    canChange: phase !== 'opened',
  }
}
