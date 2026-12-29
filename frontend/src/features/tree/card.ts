import { TOSS } from '../../lib/toss'
import { errorCode, isBannedWord, isPermissionDenied, isStorageDenied, isUniqueViolation } from '../../lib/errors'
import { countChars } from '../../lib/text'
import { kstDay } from '../../lib/time'

// accent colours the template's art (motif() in design/art.ts); the emoji stands in where there is no room for art.
export type TemplateId = 'snowflake' | 'sled' | 'house' | 'snowman' | 'tree' | 'cookie'
export type CardTemplate = { id: TemplateId; emoji: string; label: string; accent: string }
// A stored value may be an id this build no longer offers.
export type StoredTemplate = TemplateId | (string & {})

// Each id is stored in tree_cards.template, so never rename or remove one; swap only its art.
export const CARD_TEMPLATES: readonly CardTemplate[] = TOSS
  ? [
      { id: 'snowflake', emoji: '🌸', label: '매화', accent: '#b3392d' },
      { id: 'sled', emoji: '🪁', label: '연날리기', accent: '#3b5a7c' },
      { id: 'house', emoji: '🏠', label: '설날 한옥', accent: '#9c6a3a' },
      { id: 'snowman', emoji: '🐑', label: '복을 부르는 양', accent: '#d6a03a' },
      { id: 'tree', emoji: '🌲', label: '소나무', accent: '#4f7358' },
      { id: 'cookie', emoji: '🍲', label: '떡국', accent: '#8f352c' },
    ]
  : [
      { id: 'snowflake', emoji: '❄️', label: '눈 송이', accent: '#3A7CA5' },
      { id: 'sled', emoji: '🛷', label: '산타 썰매', accent: '#C83E37' },
      { id: 'house', emoji: '🏠', label: '따뜻한 집', accent: '#C68B39' },
      { id: 'snowman', emoji: '⛄', label: '눈사람', accent: '#4C7A6C' },
      { id: 'tree', emoji: '🎄', label: '크리스마스 트리', accent: '#1F5C44' },
      { id: 'cookie', emoji: '🍪', label: '쿠키', accent: '#9E6234' },
    ]

// The column is free text, so a card saved with a retired template still renders.
export const cardTemplate = (id: StoredTemplate): CardTemplate =>
  CARD_TEMPLATES.find((t) => t.id === id) ?? CARD_TEMPLATES[0]

// Keeps a stored id this build doesn't know, so saving only the letter doesn't overwrite it with the fallback.
export const draftFrom = (card: { template: StoredTemplate; letter: string } | null) => ({
  template: card?.template ?? CARD_TEMPLATES[0].id,
  letter: card?.letter ?? '',
})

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

export type SaveFailure = 'duplicate' | 'banned' | 'refused' | 'invalid' | 'gone' | 'failed'

// The card being edited no longer exists, e.g. deleted in another tab.
export class CardGoneError extends Error {
  constructor() {
    super('card_gone')
  }
}

export function saveFailure(e: unknown): SaveFailure {
  if (e instanceof CardGoneError) return 'gone'
  if (isUniqueViolation(e)) return 'duplicate'
  if (isBannedWord(e)) return 'banned'
  // Storage refuses the picture before Postgres sees the row; its error has no Postgres code.
  if (isPermissionDenied(e) || isStorageDenied(e)) return 'refused'
  if (errorCode(e) === '23514') return 'invalid'
  return 'failed'
}

export const SAVE_FAILURE_MESSAGE: Record<SaveFailure, string> = {
  duplicate: '오늘은 이미 카드를 걸었어요. 내일 또 걸 수 있어요',
  banned: '쓸 수 없는 단어가 있어요',
  refused: '지금은 카드를 걸 수 없어요',
  invalid: '편지를 확인해 주세요',
  gone: '카드를 찾을 수 없어요',
  failed: '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요',
}

// My newest card in a house, and its id when it is today's: one card a day hangs in each house, and the day changes at
// midnight in Korea (the unique index on tree_cards).
export type MyLatest = { id: string; createdAt: Date } | null
export const todaysCard = (latest: MyLatest, now: Date): string | null =>
  latest && kstDay(latest.createdAt) === kstDay(now) ? latest.id : null

// ‹ › walk one house's cards in the order its list shows them.
export type Deck = { ids: string[]; index: number }

// A card missing from its house's list (hidden, shown only to its author) goes first.
export const deckFrom = (houseIds: string[], currentId: string): Deck => {
  const index = houseIds.indexOf(currentId)
  return index < 0 ? { ids: [currentId, ...houseIds], index: 0 } : { ids: houseIds, index }
}

// Wraps at both ends.
export const stepDeck = ({ ids, index }: Deck, dir: 1 | -1): Deck => ({
  ids,
  index: (index + dir + ids.length) % ids.length,
})

// A finger moved sideways far enough, and more sideways than up or down (a scroll), turns the deck: left is the next
// card, as on a phone's photos.
export const swipeStep = (dx: number, dy: number): 1 | -1 | null =>
  Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx < 0 ? 1 : -1) : null

export const isDeck = (value: unknown): value is Deck => {
  const deck = value as Deck | null
  return (
    Array.isArray(deck?.ids) &&
    deck.ids.every((id) => typeof id === 'string') &&
    Number.isInteger(deck.index) &&
    deck.index >= 0 &&
    deck.index < deck.ids.length
  )
}

export type EscapeKeyLike = {
  key: string
  defaultPrevented: boolean
  isComposing?: boolean
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
}

export function shouldLeaveCardOnEscape(
  event: EscapeKeyLike,
  { dialogOpen, editableTarget }: { dialogOpen: boolean; editableTarget: boolean },
): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return false
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false
  return !dialogOpen && !editableTarget
}
