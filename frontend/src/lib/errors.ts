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

export const isBannedWord = (e: unknown): boolean => raisedMessage(e) === 'banned_word'
