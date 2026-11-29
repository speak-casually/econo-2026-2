const field = (e: unknown, key: 'code' | 'message'): string | null => {
  const value = typeof e === 'object' && e !== null ? (e as Record<string, unknown>)[key] : undefined
  return typeof value === 'string' ? value : null
}

export const errorCode = (e: unknown): string | null => field(e, 'code')

export const isUniqueViolation = (e: unknown): boolean => errorCode(e) === '23505'

export const isPermissionDenied = (e: unknown): boolean => errorCode(e) === '42501'

// The banned-word trigger raises a bare exception, so only its message tells it apart from other P0001s.
export const isBannedWord = (e: unknown): boolean => errorCode(e) === 'P0001' && field(e, 'message') === 'banned_word'
