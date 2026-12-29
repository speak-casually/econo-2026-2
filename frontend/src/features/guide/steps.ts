import { OCCASION } from '../../lib/occasion'
import { formatKst } from '../../lib/kst'
import { TOSS } from '../../lib/toss'
import { delivery, hangCard, opening, together } from './art'

export type GuideStep = { art: string; title: [string, string]; text: string }

// The four steps. The open time comes from app_config; without it the text leaves the time out.
export function guideSteps(openAt: Date | null): GuideStep[] {
  const at = openAt ? formatKst(openAt) : null
  return [
    {
      art: together,
      title: [OCCASION.day, '함께 여는 선물'],
      text: at ? `${at}, 미리 담아 둔 마음을 다 같이 열어요` : '미리 담아 둔 마음을 그날 다 같이 열어요',
    },
    { art: delivery, title: ['친구들과 그룹을 만들고', '집 앞에 선물을 놓아요'], text: '편지·사진·노래를 담아요. 열 때까지 비밀이에요' },
    { art: hangCard, title: ['친구 집 트리에', '마음을 담은 카드를 걸어요'], text: '같은 그룹 친구들은 걸자마자 읽을 수 있어요' },
    {
      art: opening,
      title: [TOSS ? '그날이 오면' : '알림이 오면', '다 같이 선물을 열어요'],
      text: at ? `${at}에 모든 선물이 함께 열려요` : '모든 선물이 함께 열려요',
    },
  ]
}

// One flag per account, so each account on a shared device sees the guide once.
const seenKey = (userId: string) => `guide:${userId}`

// Storage can throw (private mode, blocked site data); the guide then counts as unseen.
export function guideSeen(userId: string): boolean {
  try {
    return localStorage.getItem(seenKey(userId)) === 'seen'
  } catch {
    return false
  }
}

export function markGuideSeen(userId: string): void {
  try {
    localStorage.setItem(seenKey(userId), 'seen')
  } catch {
    /* not saved */
  }
}
