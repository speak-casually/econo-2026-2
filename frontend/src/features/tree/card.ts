import { errorCode, isBannedWord, isPermissionDenied, isUniqueViolation } from '../../lib/errors'
import { countChars } from '../../lib/text'

// Placeholder set until the designer finalizes the cards.
export const CARD_TEMPLATES = [
  { id: 'snowflake', emoji: '❄️', label: '눈 송이' },
  { id: 'sled', emoji: '🛷', label: '산타 썰매' },
  { id: 'house', emoji: '🏠', label: '따뜻한 집' },
  { id: 'snowman', emoji: '⛄', label: '눈사람' },
  { id: 'tree', emoji: '🎄', label: '크리스마스 트리' },
  { id: 'cookie', emoji: '🍪', label: '쿠키' },
] as const

export type CardTemplate = (typeof CARD_TEMPLATES)[number]
export type TemplateId = CardTemplate['id']

// The column is free text, so a card saved with a retired template still renders.
export const cardTemplate = (id: string): CardTemplate =>
  CARD_TEMPLATES.find((t) => t.id === id) ?? CARD_TEMPLATES[0]

export const LETTER_MAX = 300

export type LetterProblem = 'empty' | 'too_long'

export function validateLetter(raw: string): LetterProblem | null {
  const letter = raw.trim()
  if (!letter) return 'empty'
  return countChars(letter) > LETTER_MAX ? 'too_long' : null
}

export const LETTER_PROBLEM_MESSAGE: Record<LetterProblem, string> = {
  empty: '편지를 써 주세요',
  too_long: `편지는 ${LETTER_MAX}자까지 쓸 수 있어요`,
}

export type SaveFailure = 'duplicate' | 'banned' | 'closed' | 'invalid' | 'failed'

export function saveFailure(e: unknown): SaveFailure {
  if (isUniqueViolation(e)) return 'duplicate'
  if (isBannedWord(e)) return 'banned'
  if (isPermissionDenied(e)) return 'closed'
  if (errorCode(e) === '23514') return 'invalid'
  return 'failed'
}

export const SAVE_FAILURE_MESSAGE: Record<SaveFailure, string> = {
  duplicate: '이미 카드를 걸었어요',
  banned: '쓸 수 없는 단어가 있어요',
  closed: '카드 걸기가 마감됐어요',
  invalid: '편지를 확인해 주세요',
  failed: '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요',
}
