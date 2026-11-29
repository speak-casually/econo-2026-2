import type { Json, Tables } from '../../lib/database.types'
import { isUniqueViolation } from '../../lib/errors'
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

export async function fetchRandomCards(limit: number): Promise<TreeCard[]> {
  const { data, error } = await supabase.rpc('random_tree_cards', { p_limit: limit }).select(CARD_SELECT)
  if (error) throw error
  return data.map(toTreeCard)
}

export type CardsPage = { cards: TreeCard[]; after: string }

// RLS lets authors and admins read hidden cards, so the list filters them out itself.
// Keyset paging: `after` filters past the last row (raw key, no Date rounding), so likes or deletes
// between loads don't skip cards the way offsets do. The id tie-break makes the key unique.
export async function fetchCardsPage(sort: 'likes' | 'latest', after: string | null, size = 20): Promise<CardsPage> {
  const key = sort === 'likes' ? 'like_count' : 'created_at'
  let query = supabase.from('tree_cards').select(CARD_SELECT).eq('hidden', false)
  if (after) query = query.or(after)
  const { data, error } = await query.order(key, { ascending: false }).order('id').limit(size)
  if (error) throw error
  const last = data.at(-1)
  return { cards: data.map(toTreeCard), after: last ? keysetAfter(key, last[key], last.id) : '' }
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

export async function likeCard(cardId: string): Promise<void> {
  const { error } = await supabase.from('card_likes').insert({ card_id: cardId })
  // Already liked (e.g. in another tab) is the state we wanted.
  if (error && !isUniqueViolation(error)) throw error
}

export async function unlikeCard(cardId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('card_likes').delete().eq('card_id', cardId).eq('user_id', userId)
  if (error) throw error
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

export async function report(targetType: ReportTarget, targetId: string): Promise<'ok' | 'already'> {
  const { error } = await supabase.from('reports').insert({ target_type: targetType, target_id: targetId })
  if (isUniqueViolation(error)) return 'already'
  if (error) throw error
  return 'ok'
}

export async function fetchRandomCardIds(limit: number): Promise<string[]> {
  const { data, error } = await supabase.rpc('random_tree_cards', { p_limit: limit }).select('id')
  if (error) throw error
  return data.map((c) => c.id)
}
