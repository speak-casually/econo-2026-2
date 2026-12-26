import { TOSS } from '../../lib/toss'
import { errorCode, isBannedWord, isPermissionDenied, isStorageDenied, isUniqueViolation } from '../../lib/errors'
import { countChars } from '../../lib/text'

// accent colours the template's art (motif() in design/art.ts); the emoji stands in where there is no room for art.
export type TemplateId = 'snowflake' | 'sled' | 'house' | 'snowman' | 'tree' | 'cookie'
export type CardTemplate = { id: TemplateId; emoji: string; label: string; accent: string }
// A stored value may be an id this build no longer offers.
export type StoredTemplate = TemplateId | (string & {})

// Each id is stored in tree_cards.template, so never rename or remove one; swap only its art.
export const CARD_TEMPLATES: readonly CardTemplate[] = TOSS
  ? [
      { id: 'snowflake', emoji: '🌸', label: '매화', accent: '#c8322b' },
      { id: 'sled', emoji: '🪁', label: '연날리기', accent: '#2f62a0' },
      { id: 'house', emoji: '🏠', label: '설날 한옥', accent: '#b9702a' },
      { id: 'snowman', emoji: '🐑', label: '복을 부르는 양', accent: '#e0a020' },
      { id: 'tree', emoji: '🌲', label: '소나무', accent: '#2b6b4a' },
      { id: 'cookie', emoji: '🍲', label: '떡국', accent: '#a3322c' },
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

// A new random batch over the one on screen: a card in both stays where it is, and the others fill the rest, so the
// screen does not reshuffle under a finger.
export function mergeBatch<T extends { id: string }>(shown: T[], batch: T[]): T[] {
  const ids = new Set(shown.map((c) => c.id))
  const now = new Map(batch.map((c) => [c.id, c]))
  const rest = batch.filter((c) => !ids.has(c.id))
  return [...shown.map((c) => now.get(c.id) ?? rest.shift()).filter((c) => c !== undefined), ...rest]
}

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

export type SaveFailure = 'duplicate' | 'banned' | 'closed' | 'invalid' | 'gone' | 'failed'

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
  // Past the deadline Storage refuses the picture before Postgres sees the row; its error has no Postgres code.
  if (isPermissionDenied(e) || isStorageDenied(e)) return 'closed'
  if (errorCode(e) === '23514') return 'invalid'
  return 'failed'
}

export const SAVE_FAILURE_MESSAGE: Record<SaveFailure, string> = {
  duplicate: '이미 카드를 걸었어요',
  banned: '쓸 수 없는 단어가 있어요',
  closed: '카드 걸기가 마감됐어요',
  invalid: '편지를 확인해 주세요',
  gone: '카드를 찾을 수 없어요',
  failed: '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요',
}

// ‹ › walk a fixed shuffled order that starts at the card first opened, so ‹ returns to the card ‹ came from.
// ponytail: one batch of random ids, so past that many cards the walk loops; fetch more at the end if the tree grows large.
export type Deck = { ids: string[]; index: number }

export const deckFrom = (randomIds: string[], currentId: string): Deck => ({
  ids: [currentId, ...randomIds.filter((id) => id !== currentId)],
  index: 0,
})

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

// PostgREST or() filter for rows after (column desc, id asc) = (value, id). Quoted so timestamps parse.
export const keysetAfter = (column: string, value: string | number, id: string): string =>
  `${column}.lt."${value}",and(${column}.eq."${value}",id.gt.${id})`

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
