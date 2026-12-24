import { OCCASION } from './occasion'
const field = (e: unknown, key: 'code' | 'message'): string | null => {
  const value = typeof e === 'object' && e !== null ? (e as Record<string, unknown>)[key] : undefined
  return typeof value === 'string' ? value : null
}

export const errorCode = (e: unknown): string | null => field(e, 'code')

export const isUniqueViolation = (e: unknown): boolean => errorCode(e) === '23505'

// Postgres rejects a malformed uuid, such as one typed into a URL, with 22P02; no row can match it.
export const isInvalidUuid = (e: unknown): boolean => errorCode(e) === '22P02'

export const isPermissionDenied = (e: unknown): boolean => errorCode(e) === '42501'

// Triggers raise bare exceptions (P0001), so only the message tells them apart.
export const raisedMessage = (e: unknown): string | null => (errorCode(e) === 'P0001' ? field(e, 'message') : null)

// fetchWithTimeout's abort, as postgrest-js reports it. The request may have reached the server and committed.
export const isTimedOut = (e: unknown): boolean => field(e, 'message')?.startsWith('TimeoutError:') === true

export const isBannedWord = (e: unknown): boolean => raisedMessage(e) === 'banned_word'

// Storage refuses a write with a 403 and no Postgres code.
export const isStorageDenied = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && '__isStorageError' in e && 'statusCode' in e && e.statusCode === '403'

export const NOT_OPEN_MESSAGE = OCCASION.notOpen

// Until service_open_at the server refuses non-admin writes (BE-01 is_service_open): RPCs raise service_not_open, row and
// Storage policies just deny. After it the same denial means a deadline passed, so only a client that is itself before the
// open may read a bare denial as "not open yet".
// ponytail: judged by the device clock; one running ahead at 00:00 still shows the deadline message for a bare denial.
export const refusedBeforeOpen = (e: unknown, beforeOpen: boolean): boolean =>
  raisedMessage(e) === 'service_not_open' || (beforeOpen && (isPermissionDenied(e) || isStorageDenied(e)))
