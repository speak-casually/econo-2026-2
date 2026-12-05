import type { Json, Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import type { TemplateId } from './card'

export type TreeCard = {
  id: string
  userId: string
  template: string
  drawingPath: string | null
  stickers: Json
  letter: string
  likeCount: number
  hidden: boolean
  createdAt: Date
  author: { nickname: string; avatarPath: string | null }
}

export type CardInput = { template: TemplateId; letter: string }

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
