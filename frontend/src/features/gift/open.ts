import { isUniqueViolation, raisedMessage } from '../../lib/errors'
import { countChars } from '../../lib/text'
import { formatKst } from '../../lib/time'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import type { GiftKind } from './gift'
import type { GiftLayout } from './layout'

// What open_gift returns (BE-11). The sender comes back for both kinds; only the title tells them apart.
export type OpenedGift = {
  boxId: string
  kind: GiftKind
  openedAt: string
  sender: { nickname: string; avatarPath: string | null }
  letter: string | null
  photoPaths: string[]
  youtubeId: string | null
  letterDrawingPath: string | null
  // null for a box made before the six steps: it is shown the plain way.
  layout: GiftLayout | null
}

export const openTitle = (kind: GiftKind, nickname: string): string =>
  kind === 'manito' ? `🎁 마니또는 ${nickname}님이었어요` : `${nickname}님의 선물`

export type OpenFailure = 'not_opened_yet' | 'not_recipient' | 'failed'

export const openFailureMessage = (failure: OpenFailure, openAt: Date): string =>
  ({
    // The device clock said the box could open, the server's did not.
    not_opened_yet: `${formatKst(openAt)}에 열 수 있어요`,
    not_recipient: '내 선물이 아니에요',
    failed: SAVE_FAILURE_MESSAGE.failed,
  })[failure]

export function openFailure(e: unknown): OpenFailure {
  const code = raisedMessage(e)
  return code === 'not_opened_yet' || code === 'not_recipient' ? code : 'failed'
}

// YT.PlayerState values; the carol waits while the song plays and comes back on pause or end.
export function carolOnPlayerState(state: number): 'pause' | 'resume' | null {
  if (state === 1) return 'pause'
  return state === 0 || state === 2 ? 'resume' : null
}

export const REPLY_MAX = 50

export type ReplyProblem = 'empty' | 'too_long'

export function validateReply(raw: string): ReplyProblem | null {
  const message = raw.trim()
  if (!message) return 'empty'
  return countChars(message) > REPLY_MAX ? 'too_long' : null
}

export const replyFailureMessage = (e: unknown): string =>
  isUniqueViolation(e) ? '이미 답장했어요' : SAVE_FAILURE_MESSAGE.failed
