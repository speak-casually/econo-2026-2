import type { Tables } from '../../lib/database.types'
import { errorCode, isUniqueViolation, raisedMessage } from '../../lib/errors'
import { correctScreens, isFresh, keepFor, keptScreens, type Kept } from '../../lib/screenData'
import { PICTURE_CACHE_SECONDS } from '../../lib/image'
import { supabase } from '../../lib/supabase'
import { CardGoneError, keysetAfter, type StoredTemplate } from './card'
import { parseStickers, type CardSticker } from './stickers'

export type TreeCard = {
  id: string
  userId: string
  template: StoredTemplate
  drawingPath: string | null
  stickers: CardSticker[]
  letter: string
  likeCount: number
  hidden: boolean
  createdAt: Date
  author: { nickname: string; avatarPath: string | null }
}

// drawing: a Blob is a new picture to upload, a string is the stored path to keep, null is no picture (the template shows).
export type CardInput = { template: StoredTemplate; letter: string; stickers: CardSticker[]; drawing: Blob | string | null }

const CARD_SELECT = '*, profiles!tree_cards_user_id_fkey(nickname, avatar_path)'

type CardRow = Tables<'tree_cards'> & { profiles: { nickname: string; avatar_path: string | null } }

const toTreeCard = (row: CardRow): TreeCard => ({
  id: row.id,
  userId: row.user_id,
  template: row.template,
  drawingPath: row.drawing_path,
  stickers: parseStickers(row.stickers),
  letter: row.letter,
  likeCount: row.like_count,
  hidden: row.hidden,
  createdAt: new Date(row.created_at),
  author: { nickname: row.profiles.nickname, avatarPath: row.profiles.avatar_path },
})

// FE-13's random list and FE-06's deck draw this many; the tree shows TREE_CARD_LIMIT, sized to its art.
export const RANDOM_BATCH = 50

// The tree and the card lists are not loaded again within this time.
export const CARDS_FRESH_MS = 60_000

// Screens that show cards keep them under `cards:…`, as { cards }.
type KeptCards = { cards: TreeCard[] }

// A card some screen already showed, so opening it need not wait. The newest copy wins.
export function keptCard(id: string, screens = keptScreens()): { card: TreeCard; fresh: boolean } | null {
  const copies = [...screens]
    .filter(([key]) => key.startsWith('cards:'))
    .flatMap(([, entry]) => {
      const card = (entry.data as KeptCards).cards.find((c) => c.id === id)
      return card ? [{ card, entry }] : []
    })
    .sort((a, b) => b.entry.at - a.entry.at)
  return copies.length > 0 ? { card: copies[0].card, fresh: isFresh(copies[0].entry, CARDS_FRESH_MS) } : null
}

// The cards I liked, kept under `likes:…`.
export type KeptLikes = { userId: string; cardIds: string[] }

// My like shows on the kept screens from the tap on, rather than lose every kept card. Returns what to call with the
// result: 'failed' takes it back, and 'already' (done in another tab) takes back only the count, which did not know of
// it and is loaded again. What loaded meanwhile may count the like or not, so it is loaded again too.
function keepLike(cardId: string, liked: boolean): (result: 'changed' | 'already' | 'failed') => void {
  const tappedAt = Date.now()
  const setLike = (key: string, entry: Kept, on: boolean): Kept | undefined => {
    if (key.startsWith('me:')) return undefined
    if (key.startsWith('likes:')) {
      const likes = entry.data as KeptLikes
      const others = likes.cardIds.filter((id) => id !== cardId)
      return { ...entry, data: { ...likes, cardIds: on ? [...others, cardId] : others } }
    }
    if (!key.startsWith('cards:')) return entry
    const kept = entry.data as KeptCards
    const cards = kept.cards.map((c) => (c.id === cardId ? { ...c, likeCount: c.likeCount + (on ? 1 : -1) } : c))
    return { ...entry, data: { ...kept, cards } }
  }
  correctScreens((key, entry) => setLike(key, entry, liked))
  return (result) =>
    correctScreens((key, entry) => {
      if (!/^(cards|likes):/.test(key)) return entry
      if (entry.at >= tappedAt) return { ...entry, at: 0 }
      if (result === 'changed' || (result === 'already' && key.startsWith('likes:'))) return entry
      const back = setLike(key, entry, !liked)
      return back && result === 'already' ? { ...back, at: 0 } : back
    })
}

export async function fetchRandomCards(limit: number): Promise<TreeCard[]> {
  const { data, error } = await supabase.rpc('random_tree_cards', { p_limit: limit }).select(CARD_SELECT)
  if (error) throw error
  return data.map(toTreeCard)
}

// after: the cursor for the next page, null when this page came back empty.
export type CardsPage = { cards: TreeCard[]; after: string | null }

// RLS lets authors and admins read hidden cards, so the list filters them out itself.
// Keyset paging: `after` filters past the last row (raw key, no Date rounding), so deletes or likes on
// cards already shown don't shift later pages the way offsets do. A card not yet shown that gains likes
// past the cursor is still missed until the list reloads. The id tie-break makes the key unique.
export async function fetchCardsPage(sort: 'likes' | 'latest', after: string | null, size = 20): Promise<CardsPage> {
  const key = sort === 'likes' ? 'like_count' : 'created_at'
  let query = supabase.from('tree_cards').select(CARD_SELECT).eq('hidden', false)
  if (after) query = query.or(after)
  const { data, error } = await query.order(key, { ascending: false }).order('id').limit(size)
  if (error) throw error
  const last = data.at(-1)
  return { cards: data.map(toTreeCard), after: last ? keysetAfter(key, last[key], last.id) : null }
}

export async function fetchCard(id: string): Promise<TreeCard | null> {
  const { data, error } = await supabase.from('tree_cards').select(CARD_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  return data && toTreeCard(data)
}

export async function countVisibleCards(): Promise<number> {
  const { count, error } = await supabase
    .from('tree_cards')
    .select('*', { count: 'exact', head: true })
    .eq('hidden', false)
  if (error) throw error
  return count ?? 0
}

// tree_cards.user_id is unique: one card per person.
export async function fetchCardBy(userId: string): Promise<TreeCard | null> {
  const { data, error } = await supabase.from('tree_cards').select(CARD_SELECT).eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data && toTreeCard(data)
}

export async function fetchMyCard(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('tree_cards').select('id').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data?.id ?? null
}

// For the home, where an answer up to a minute old will do; the editors ask anew.
export const keptMyCard = (userId: string): Promise<string | null> =>
  keepFor(`mycard:${userId}`, CARDS_FRESH_MS, () => fetchMyCard(userId))

// The cards I liked show a filled heart. RLS lets a liker read their own likes.
// ponytail: at most 1000 rows (max_rows). Past that a liked card may open unfilled, and a tap corrects it; page it then.
export async function fetchMyLikes(userId: string): Promise<KeptLikes> {
  const { data, error } = await supabase.from('card_likes').select('card_id').eq('user_id', userId)
  if (error) throw error
  return { userId, cardIds: data.map((l) => l.card_id) }
}

const cardImages = () => supabase.storage.from('card-images')

// Best effort, and never a picture some card still points to: a save whose reply was lost may have stored the path.
async function removeDrawing(path: string): Promise<void> {
  const used = await supabase.from('tree_cards').select('id').eq('drawing_path', path).limit(1)
  if (used.error || used.data.length > 0) return
  const { error } = await cardImages().remove([path])
  if (error) console.error('card image remove failed', error)
}

// FE-15: upload the new picture, write the row, then delete the picture the row no longer points to. When the row
// is refused, the picture just uploaded goes instead. The update policy matches the owner's own card whatever the
// deadline, so 0 rows (single() makes that PGRST116) means the card was deleted, e.g. in another tab.
async function writeCard(userId: string, input: CardInput, previous: { id: string; drawingPath: string | null } | null): Promise<string> {
  let drawing_path = input.drawing instanceof Blob ? null : input.drawing
  if (input.drawing instanceof Blob) {
    // card-images takes png and webp only; the type is the one the browser could encode.
    const type = input.drawing.type === 'image/webp' ? 'webp' : 'png'
    drawing_path = `${userId}/${crypto.randomUUID()}.${type}`
    const { error } = await cardImages().upload(drawing_path, input.drawing, { contentType: `image/${type}`, cacheControl: PICTURE_CACHE_SECONDS })
    if (error) throw error
  }
  const row = { template: input.template, letter: input.letter.trim(), stickers: input.stickers, drawing_path }
  const cards = supabase.from('tree_cards')
  const { data, error } = await (previous ? cards.update(row).eq('id', previous.id) : cards.insert(row)).select('id').single()
  if (error) {
    if (drawing_path && input.drawing instanceof Blob) await removeDrawing(drawing_path)
    throw previous && errorCode(error) === 'PGRST116' ? new CardGoneError() : error
  }
  if (previous?.drawingPath && previous.drawingPath !== drawing_path) await removeDrawing(previous.drawingPath)
  return data.id
}

export const createCard = (userId: string, input: CardInput): Promise<string> => writeCard(userId, input, null)

export async function updateCard(card: Pick<TreeCard, 'id' | 'userId' | 'drawingPath'>, input: CardInput): Promise<void> {
  await writeCard(card.userId, input, card)
}

// 0 rows deleted (RLS, already gone) becomes an error instead of a silent success. The card's picture goes with it.
export async function deleteCard(id: string): Promise<void> {
  const { data, error } = await supabase.from('tree_cards').delete().eq('id', id).select('id, drawing_path').single()
  if (error) throw error
  if (data.drawing_path) await removeDrawing(data.drawing_path)
}

// The stored picture's bytes, for drawing on top of it. Not the public URL: the browser may hold that response
// from an <img> without CORS headers, and a canvas cannot export pixels read from it. Deleting a card deletes its
// picture, so a missing picture is reported as the card gone when the card is gone too.
export async function downloadCardImage(card: { id: string; drawingPath: string }): Promise<Blob> {
  const { data, error } = await cardImages().download(card.drawingPath)
  if (!error) return data
  const row = await supabase.from('tree_cards').select('id').eq('id', card.id).maybeSingle()
  throw !row.error && !row.data ? new CardGoneError() : error
}

export const cardImageUrl = (path: string): string =>
  cardImages().getPublicUrl(path).data.publicUrl

export const avatarUrl = (path: string): string =>
  supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl

export type Liker = { userId: string; nickname: string; avatarPath: string | null }

// false: already liked (e.g. in another tab), which is the state we wanted but adds nothing to the count.
export async function likeCard(cardId: string): Promise<boolean> {
  const settle = keepLike(cardId, true)
  const { error } = await supabase.from('card_likes').insert({ card_id: cardId })
  settle(isUniqueViolation(error) ? 'already' : error ? 'failed' : 'changed')
  if (isUniqueViolation(error)) return false
  if (error) throw error
  return true
}

// false: there was no like to remove.
export async function unlikeCard(cardId: string, userId: string): Promise<boolean> {
  const settle = keepLike(cardId, false)
  const { data, error } = await supabase
    .from('card_likes')
    .delete()
    .eq('card_id', cardId)
    .eq('user_id', userId)
    .select('card_id')
  settle(error ? 'failed' : data.length ? 'changed' : 'already')
  if (error) throw error
  return data.length > 0
}

// RLS returns every liker only to the card's author; anyone else gets at most their own like.
export async function fetchLikers(cardId: string): Promise<Liker[]> {
  const { data, error } = await supabase
    .from('card_likes')
    .select('user_id, profiles!card_likes_user_id_fkey(nickname, avatar_path)')
    .eq('card_id', cardId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map(({ user_id, profiles }) => ({ userId: user_id, nickname: profiles.nickname, avatarPath: profiles.avatar_path }))
}

export type ReportTarget = 'card' | 'profile'

// Ids match the reports.reason check in BE-03.
export const REPORT_REASONS = [
  { id: 'abuse', label: '욕설·비하' },
  { id: 'sexual', label: '성적인 내용' },
  { id: 'spam', label: '광고·홍보' },
  { id: 'privacy', label: '개인정보 노출' },
  { id: 'other', label: '기타' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['id']

export type ReportResult = 'ok' | 'already' | 'missing' | 'rate_limited'

export async function report(targetType: ReportTarget, targetId: string, reason: ReportReason): Promise<ReportResult> {
  const { error } = await supabase.from('reports').insert({ target_type: targetType, target_id: targetId, reason })
  if (isUniqueViolation(error)) return 'already'
  const raised = raisedMessage(error)
  if (raised === 'target_not_found') return 'missing'
  if (raised === 'rate_limited') return 'rate_limited'
  if (error) throw error
  return 'ok'
}

let drawing: Promise<TreeCard[]> | null = null

// The cards ‹ › walk when a card was opened without an order (from the tree or a link). Drawn whole, not as ids, and
// kept like a list's cards, so each next card shows from here at once instead of being asked for after the tap.
export function deckCards(): Promise<TreeCard[]> {
  const held = keptScreens().get('cards:deck')
  if (held && isFresh(held, CARDS_FRESH_MS)) return Promise.resolve((held.data as KeptCards).cards)
  const into = keptScreens()
  drawing ??= fetchRandomCards(RANDOM_BATCH)
    .then((cards) => {
      into.set('cards:deck', { data: { cards }, at: Date.now() })
      return cards
    })
    .finally(() => {
      drawing = null
    })
  return drawing
}
