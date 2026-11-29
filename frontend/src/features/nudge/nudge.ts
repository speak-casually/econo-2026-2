import { fetchAppConfig, kstDay, phaseAt, type Phase } from '../../lib/time'
import { fetchMyGroups, type GroupSummary } from '../group/home'
import { hasSentGift } from '../notify/notify'
import { fetchMyCard } from '../tree/api'

export type Nudge = 'card' | 'gift' | 'open'

// groups in join order: the gift and open banners use the first. sentGift counts a box in any group.
export type NudgeState = { hasCard: boolean; groups: GroupSummary[]; sentGift: boolean; phase: Phase; treeClosed: boolean }

export function pickNudge({ hasCard, groups, sentGift, phase, treeClosed }: NudgeState): Nudge | null {
  if (groups.length > 0 && phase === 'opened') return 'open'
  if (groups.length > 0 && phase === 'gifting' && !sentGift) return 'gift'
  if (!hasCard && !treeClosed) return 'card'
  return null
}

// The banner reads `${text} · ${action}` when there is an action.
export type NudgeBanner = { nudge: Nudge; text: string; action: string | null; to: string }

export function nudgeBanner(state: NudgeState): NudgeBanner | null {
  const nudge = pickNudge(state)
  const [first] = state.groups
  switch (nudge) {
    case 'card':
      return { nudge, text: '아직 카드를 걸지 않았어요', action: '카드 걸기', to: '/cards/new' }
    case 'gift':
      return { nudge, text: `${first.name}에 아직 선물을 놓지 않았어요`, action: null, to: `/groups/${first.id}` }
    case 'open':
      return { nudge, text: '🎁 선물이 열렸어요!', action: '열어보기', to: `/groups/${first.id}/open` }
    case null:
      return null
  }
}

export async function fetchNudgeState(userId: string): Promise<NudgeState> {
  const [config, card, groups, sentGift] = await Promise.all([
    fetchAppConfig(),
    fetchMyCard(userId),
    fetchMyGroups(userId),
    hasSentGift(userId),
  ])
  const now = new Date()
  return { hasCard: card !== null, groups, sentGift, phase: phaseAt(config, now), treeClosed: now >= config.treeDeadlineAt }
}

// Each banner remembers the KST day it was closed, so closing the card banner in the morning of 12/25 still
// lets the open banner show at 12:25. Storage can throw in private modes; the banner then shows again.
const closedKey = (nudge: Nudge) => `nudgeClosed:${nudge}`

export function isNudgeClosed(nudge: Nudge, now: Date): boolean {
  try {
    return localStorage.getItem(closedKey(nudge)) === String(kstDay(now))
  } catch {
    return false
  }
}

export function closeNudge(nudge: Nudge, now: Date): void {
  try {
    localStorage.setItem(closedKey(nudge), String(kstDay(now)))
  } catch {
    // The banner hides for this visit anyway.
  }
}
