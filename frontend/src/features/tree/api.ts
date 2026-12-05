import type { Json, Tables } from '../../lib/database.types'
import { isUniqueViolation, raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { keysetAfter, type StoredTemplate } from './card'

export type TreeCard = {
  id: string
  userId: string
  template: StoredTemplate
  drawingPath: string | null
  stickers: Json
  letter: string
  likeCount: number
  hidden: boolean
  createdAt: Date
  author: { nickname: string; avatarPath: string | null }
}

export type CardInput = { template: StoredTemplate; letter: string }

const CARD_SELECT = '*, profiles!tree_cards_user_id_fkey(nickname, avatar_path)'

type CardRow = Tables<'tree_cards'> & { profiles: { nickname: string; avatar_path: string | null } }

const toTreeCard = (row: CardRow): TreeCard => ({
  id: row.id,
  userId: row.user_id,
  template: row.template,
  drawingPath: row.drawing_path,
  stickers: row.stickers,
  letter: row.letter,
  likeCount: row.like_count,
  hidden: row.hidden,
  createdAt: new Date(row.created_at),
  author: { nickname: row.profiles.nickname, avatarPath: row.profiles.avatar_path },
})

// FE-13's random list and FE-06's deck draw this many; the tree shows TREE_CARD_LIMIT, sized to its art.
export const RANDOM_BATCH = 50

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

export async function createCard({ template, letter }: CardInput): Promise<string> {
  const { data, error } = await supabase
    .from('tree_cards')
    .insert({ template, letter: letter.trim() })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

// RLS turns an update of someone else's card into 0 rows with no error; single() makes that an error.
export async function updateCard(id: string, { template, letter }: CardInput): Promise<void> {
  const { error } = await supabase
    .from('tree_cards')
    .update({ template, letter: letter.trim() })
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw error
}

// Same as updateCard: 0 rows deleted (RLS, already gone) becomes an error instead of a silent success.
export async function deleteCard(id: string): Promise<void> {
  const { error } = await supabase.from('tree_cards').delete().eq('id', id).select('id').single()
  if (error) throw error
}

export const avatarUrl = (path: string): string =>
  supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl

export type Liker = { userId: string; nickname: string; avatarPath: string | null }

export async function fetchMyLike(cardId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('card_likes')
    .select('card_id')
    .eq('card_id', cardId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data !== null
}

// false: already liked (e.g. in another tab), which is the state we wanted but adds nothing to the count.
export async function likeCard(cardId: string): Promise<boolean> {
  const { error } = await supabase.from('card_likes').insert({ card_id: cardId })
  if (isUniqueViolation(error)) return false
  if (error) throw error
  return true
}

// false: there was no like to remove.
export async function unlikeCard(cardId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('card_likes')
    .delete()
    .eq('card_id', cardId)
    .eq('user_id', userId)
    .select('card_id')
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

export async function fetchRandomCardIds(limit: number): Promise<string[]> {
  const { data, error } = await supabase.rpc('random_tree_cards', { p_limit: limit }).select('id')
  if (error) throw error
  return data.map((c) => c.id)
}
