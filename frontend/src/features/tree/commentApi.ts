import { isUniqueViolation } from '../../lib/errors'
import { correctScreens } from '../../lib/screenData'
import { supabase } from '../../lib/supabase'
import type { TreeCard } from './api'

export const COMMENT_MAX = 100

export type Comment = {
  id: string
  userId: string
  body: string
  likeCount: number
  liked: boolean
  // Taken down by an admin; only its writer and admins get to see it at all.
  hidden: boolean
  createdAt: Date
  author: { nickname: string; avatarPath: string | null }
}

const COMMENT_SELECT = '*, profiles!card_comments_user_id_fkey(nickname, avatar_path), comment_likes(user_id)'

type CommentRow = {
  id: string
  user_id: string
  body: string
  like_count: number
  hidden: boolean
  created_at: string
  profiles: { nickname: string; avatar_path: string | null }
  // RLS returns my own like only.
  comment_likes: { user_id: string }[]
}

const toComment = (row: CommentRow): Comment => ({
  id: row.id,
  userId: row.user_id,
  body: row.body,
  likeCount: row.like_count,
  liked: row.comment_likes.length > 0,
  hidden: row.hidden,
  createdAt: new Date(row.created_at),
  author: { nickname: row.profiles.nickname, avatarPath: row.profiles.avatar_path },
})

export const commentsKey = (cardId: string) => `comments:${cardId}`

// Newest first, so a comment just written shows right under the box it was written in.
// ponytail: the server returns 1000 rows at most; page them if one card ever gets that many.
export async function fetchComments(cardId: string): Promise<Comment[]> {
  const { data, error } = await supabase.from('card_comments').select(COMMENT_SELECT).eq('card_id', cardId).order('created_at', { ascending: false })
  if (error) throw error
  return data.map(toComment)
}

// Changes the kept comments of a card, and the screens showing them. reload also asks the server for them again, which
// drops an answer already on its way that may not know of the change.
function keepComments(cardId: string, fix: (comments: Comment[]) => Comment[], reload: boolean, counted = 0): void {
  correctScreens((key, entry) => {
    if (key === commentsKey(cardId)) return { data: fix(entry.data as Comment[]), at: reload ? 0 : entry.at }
    if (!counted || !key.startsWith('cards:')) return entry
    const kept = entry.data as { cards: TreeCard[] }
    if (!kept.cards.some((c) => c.id === cardId)) return entry
    return { ...entry, data: { ...kept, cards: kept.cards.map((c) => (c.id === cardId ? { ...c, commentCount: c.commentCount + counted } : c)) } }
  })
}

const same = (comments: Comment[]) => comments

export async function addComment(cardId: string, body: string): Promise<void> {
  const { data, error } = await supabase.from('card_comments').insert({ card_id: cardId, body: body.trim() }).select(COMMENT_SELECT).single()
  if (error) {
    // One with no clear answer may have reached the server.
    keepComments(cardId, same, true)
    throw error
  }
  const added = toComment(data)
  keepComments(cardId, (list) => [added, ...list.filter((c) => c.id !== added.id)], true, 1)
}

export async function deleteComment(cardId: string, comment: Comment): Promise<void> {
  const { data, error } = await supabase.from('card_comments').delete().eq('id', comment.id).select('id')
  if (error) {
    keepComments(cardId, same, true)
    throw error
  }
  // No row: already deleted in another tab, and a hidden one was never counted.
  keepComments(cardId, (list) => list.filter((c) => c.id !== comment.id), true, data.length > 0 && !comment.hidden ? -1 : 0)
}

// The heart turns at the tap and turns back if the server refuses.
export async function setCommentLike(cardId: string, comment: Comment, userId: string, liked: boolean): Promise<void> {
  const turn = (on: boolean) => (list: Comment[]) =>
    list.map((c) => (c.id === comment.id && c.liked !== on ? { ...c, liked: on, likeCount: c.likeCount + (on ? 1 : -1) } : c))
  keepComments(cardId, turn(liked), false)
  const likes = supabase.from('comment_likes')
  const { error } = await (liked
    ? likes.insert({ comment_id: comment.id })
    : likes.delete().eq('comment_id', comment.id).eq('user_id', userId))
  const failed = error && !isUniqueViolation(error)
  keepComments(cardId, failed ? turn(!liked) : same, true)
  if (failed) throw error
}
