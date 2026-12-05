import { FunctionsHttpError } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import { errorCode, raisedMessage } from '../../lib/errors'
import { PENDING_COLUMN_MISSING, pendingFrom, pendingRpc } from '../../lib/pending'
import { safeReturnTo } from '../../lib/returnTo'
import { supabase } from '../../lib/supabase'
import { countChars } from '../../lib/text'
import { phaseAt, type AppConfig, type PhaseTimes } from '../../lib/time'

export type NotifyChannel = 'kakao' | 'email'

// channel is null until the user picks one.
export type NotifySettings = { channel: NotifyChannel | null; email: string | null }

export type NotifyPrompt = 'before_save' | 'after_save' | null

export function notifyPromptTiming({
  channel,
  beforeOpen,
  hasSaved,
}: {
  channel: NotifyChannel | null
  beforeOpen: boolean
  hasSaved: boolean
}): NotifyPrompt {
  if (channel || !beforeOpen) return null
  return hasSaved ? 'before_save' : 'after_save'
}

// The prompt for a card or gift editor. settings is null while BE-01 has nowhere to save a channel.
export const notifyPrompt = (settings: NotifySettings | null, config: AppConfig, hasSaved: boolean): NotifyPrompt =>
  settings &&
  notifyPromptTiming({ channel: settings.channel, beforeOpen: phaseAt(config, new Date()) !== 'opened', hasSaved })

export const EMAIL_MAX = 254

// The same pattern as BE-01's check on user_settings.notify_email.
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function validateEmail(raw: string): 'invalid' | null {
  const email = raw.trim()
  return countChars(email) <= EMAIL_MAX && EMAIL_PATTERN.test(email) ? null : 'invalid'
}

export const EMAIL_INVALID_MESSAGE = '이메일 주소를 확인해 주세요'

export const KAKAO_CONSENT_PATH = '/auth/kakao-consent'

export function kakaoConsentUrl({ restKey, origin, state }: { restKey: string; origin: string; state: string }): string {
  const params = new URLSearchParams({
    client_id: restKey,
    redirect_uri: origin + KAKAO_CONSENT_PATH,
    response_type: 'code',
    scope: 'talk_message',
    state,
  })
  return `https://kauth.kakao.com/oauth/authorize?${params}`
}

// How a trip to Kakao's consent screen ended; the sheet shows it when it reopens.
export type ConsentOutcome = 'connected' | 'declined' | 'retry' | 'mismatch' | 'failed' | 'unconfigured'

export type ConsentFailure = Exclude<ConsentOutcome, 'connected'>

export const CONSENT_MESSAGE: Record<ConsentFailure, string> = {
  declined: '메시지 전송에 동의해야 카카오톡으로 받을 수 있어요',
  retry: '다시 시도해 주세요',
  mismatch: '로그인한 카카오 계정으로 허용해 주세요',
  failed: '카카오 연결에 실패했어요. 잠시 후 다시 시도해 주세요',
  unconfigured: '카카오 설정이 없어 지금은 허용할 수 없어요',
}

// BE-16's error codes for connect-kakao-message.
const CONNECT_FAILURE = new Map<unknown, ConsentOutcome>([
  ['missing_code', 'retry'],
  ['unauthorized', 'retry'],
  ['kakao_user_mismatch', 'mismatch'],
  ['kakao_exchange_failed', 'failed'],
])

const CONSENT_TRIP_KEY = 'kakaoConsent'

type ConsentTrip = { state: string; returnTo: string; returnState: unknown }

// Leaves for Kakao and returns nothing, or returns why it could not leave.
export function startKakaoConsent(returnState: unknown): ConsentFailure | null {
  const restKey = import.meta.env.VITE_KAKAO_REST_API_KEY
  if (!restKey) return 'unconfigured'
  const state = crypto.randomUUID()
  const trip: ConsentTrip = { state, returnTo: location.pathname + location.search, returnState }
  try {
    sessionStorage.setItem(CONSENT_TRIP_KEY, JSON.stringify(trip))
  } catch {
    // Without the stored state the callback could not verify Kakao's answer.
    return 'retry'
  }
  location.assign(kakaoConsentUrl({ restKey, origin: location.origin, state }))
  return null
}

function takeConsentTrip(): ConsentTrip | null {
  try {
    const raw = sessionStorage.getItem(CONSENT_TRIP_KEY)
    sessionStorage.removeItem(CONSENT_TRIP_KEY)
    const trip: unknown = raw && JSON.parse(raw)
    return typeof trip === 'object' && trip !== null && 'state' in trip && typeof trip.state === 'string' &&
      'returnTo' in trip && typeof trip.returnTo === 'string'
      ? (trip as ConsentTrip)
      : null
  } catch {
    return null
  }
}

async function connectKakaoMessage(code: string, redirectUri: string): Promise<ConsentOutcome> {
  const { data, error } = await supabase.functions.invoke<{ talk_message: boolean }>('connect-kakao-message', {
    body: { code, redirect_uri: redirectUri },
  })
  if (!error) return data?.talk_message === true ? 'connected' : 'declined'
  console.error('connect-kakao-message failed', error)
  const body: unknown = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null
  const reason = typeof body === 'object' && body !== null && 'error' in body ? body.error : null
  return CONNECT_FAILURE.get(reason) ?? 'failed'
}

// Kakao's answer counts only when its state matches the one this tab stored before leaving. fromSheet is false
// when no trip was stored, so the callback was not reached from the sheet and should not reopen it.
export async function finishKakaoConsent(
  search: string,
  origin: string,
): Promise<{ to: string; returnState: unknown; outcome: ConsentOutcome; fromSheet: boolean }> {
  const trip = takeConsentTrip()
  const params = new URLSearchParams(search)
  const code = params.get('code')
  const kakaoError = params.get('error')
  const outcome: ConsentOutcome =
    !trip || trip.state !== params.get('state') ? 'retry'
    : kakaoError === 'access_denied' ? 'declined'
    : kakaoError ? 'failed'
    : !code ? 'retry'
    : await connectKakaoMessage(code, origin + KAKAO_CONSENT_PATH).catch((e: unknown): ConsentOutcome => {
        console.error('connect-kakao-message threw', e)
        return 'failed'
      })
  return { to: safeReturnTo(trip?.returnTo ?? null), returnState: trip?.returnState, outcome, fromSheet: trip !== null }
}

// null while BE-01 has not added the columns: with nowhere to save a channel, nobody is asked.
export async function fetchNotifySettings(userId: string): Promise<NotifySettings | null> {
  const { data, error } = await pendingFrom('user_settings')
    .select('notify_channel, notify_email')
    .eq('user_id', userId)
    .maybeSingle()
  // ponytail: until BE-01 lands, PostgREST answers 400 42703 for the missing columns; delete this line with the
  // PendingColumns entry.
  if (errorCode(error) === PENDING_COLUMN_MISSING) return null
  if (error) throw error
  return data && { channel: data.notify_channel, email: data.notify_email }
}

// FE-18: the required sheet asks only while no channel is saved and the boxes have not opened.
export const requiredSheetSkips = (settings: NotifySettings, config: PhaseTimes, now: Date): boolean =>
  settings.channel !== null || phaseAt(config, now) === 'opened'

export async function fetchKakaoReady(): Promise<boolean> {
  const { data, error } = await pendingRpc('kakao_message_ready', {})
  if (error) throw error
  return data
}

export async function setNotifyChannel(channel: NotifyChannel, email: string): Promise<void> {
  const { error } = await pendingRpc('set_notify_channel', {
    p_channel: channel,
    p_email: channel === 'email' ? email.trim() : null,
  })
  if (error) throw error
}

export type ChannelSaveFailure = 'kakao_not_ready' | 'invalid_email' | 'profile_required' | 'deadline_passed' | 'failed'

export function channelSaveFailure(e: unknown): ChannelSaveFailure {
  const code = raisedMessage(e)
  return code === 'kakao_not_ready' || code === 'invalid_email' || code === 'profile_required' || code === 'deadline_passed'
    ? code
    : 'failed'
}

export async function hasSentGift(userId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('gift_box_contents')
    .select('box_id', { count: 'exact', head: true })
    .eq('sender_id', userId)
  if (error) throw error
  return (count ?? 0) > 0
}

// consent: how a trip to Kakao ended, when the sheet reopens after one. returnState: router state for the
// screen to get back after that trip, such as an unsaved card draft.
export type NotifySheetRequest = { consent?: ConsentOutcome; returnState?: unknown }

// Shows the required sheet over whatever screen is up and resolves when it closes: true when the caller may
// go on (a channel is saved, or asking no longer applies), false when the sheet sent the user elsewhere.
export type OpenNotifySheet = (request?: NotifySheetRequest) => Promise<boolean>

export const NotifySheetContext = createContext<OpenNotifySheet | null>(null)

export function useNotifySheet(): OpenNotifySheet {
  const open = useContext(NotifySheetContext)
  if (!open) throw new Error('useNotifySheet outside <NotifySheetProvider>')
  return open
}
