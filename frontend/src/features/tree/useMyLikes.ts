import { useScreenData } from '../../lib/screenData'
import { CARDS_FRESH_MS, fetchMyLikes } from './api'

// The cards I liked, shared by the card list and the card view. ready is false until the first answer, good or bad.
export function useMyLikes(userId: string | undefined): { ready: boolean; cardIds: string[] } {
  const { state } = useScreenData(
    userId ? `likes:${userId}` : null,
    async () => (userId ? fetchMyLikes(userId) : null),
    null,
    CARDS_FRESH_MS,
  )
  const likes = state.status === 'ready' ? state.data : null
  return { ready: state.status !== 'loading', cardIds: likes && likes.userId === userId ? likes.cardIds : [] }
}
