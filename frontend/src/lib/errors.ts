const field = (e: unknown, key: 'code' | 'message'): string | null => {
  const value = typeof e === 'object' && e !== null ? (e as Record<string, unknown>)[key] : undefined
  return typeof value === 'string' ? value : null
}

export const errorCode = (e: unknown): string | null => field(e, 'code')

// Our RPCs and triggers raise bare exceptions (P0001) whose message is the reason, e.g. 'profile_exists'.
export const errorMessage = (e: unknown): string | null => field(e, 'message')

export const isUniqueViolation = (e: unknown): boolean => errorCode(e) === '23505'

// Postgres rejects a malformed uuid, such as one typed into a URL, with 22P02; no row can match it.
export const isInvalidUuid = (e: unknown): boolean => errorCode(e) === '22P02'

export const isPermissionDenied = (e: unknown): boolean => errorCode(e) === '42501'

// The banned-word trigger raises a bare exception, so only its message tells it apart from other P0001s.
export const isBannedWord = (e: unknown): boolean => errorCode(e) === 'P0001' && errorMessage(e) === 'banned_word'
