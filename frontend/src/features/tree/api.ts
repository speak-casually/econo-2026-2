import type { Json } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'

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

export async function fetchRandomCards(limit: number): Promise<TreeCard[]> {
  const { data, error } = await supabase
    .rpc('random_tree_cards', { p_limit: limit })
    .select('*, profiles!tree_cards_user_id_fkey(nickname, avatar_path)')
  if (error) throw error
  return data.map((row) => ({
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
  }))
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

export const avatarUrl = (path: string): string =>
  supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
