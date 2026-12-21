import { isPermissionDenied, isUniqueViolation, raisedMessage } from '../../lib/errors'
import { countChars } from '../../lib/text'
import { formatKst } from '../../lib/time'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import type { GiftKind } from './gift'

// What open_gift returns (BE-11). The sender comes back for both kinds; only the title tells them apart.
export type OpenedGift = {
  boxId: string
  kind: GiftKind
  openedAt: string
  sender: { nickname: string; avatarPath: string | null }
  letter: string | null
  photoPaths: string[]
  youtubeId: string | null
}

export const openTitle = (kind: GiftKind, nickname: string): string =>
  kind === 'manito' ? `🎁 마니또는 ${nickname}님이었어요` : `${nickname}님의 선물`

// A received box's button is named by the word shown under the box plus the rest, heard only by screen readers,
// so the spoken name starts with what is seen. sender is known once the box is opened in this visit.
export function boxButtonName(kind: GiftKind, sender: string | undefined, n: number, opened: boolean) {
  const [shown, rest] = kind === 'manito' ? ['마니또', ' 선물'] : sender ? [sender, '님의 선물'] : ['선물', '']
  return { shown, rest: `${rest} ${n}${opened ? ', 열어 봄' : ''}` }
}

// Which box the open page picks on arrival, and whether it opens at once. A box asked for by link (from the house)
// opens straight away, since the tap that brought the user here was already 선물 열기; otherwise the first box,
// opened only if it was opened on an earlier visit.
export function startingBox(boxes: { id: string; openedAt: string | null }[], wanted: string | null): { id: string; open: boolean } {
  const asked = wanted ? boxes.find((b) => b.id === wanted) : undefined
  return asked ? { id: asked.id, open: true } : { id: boxes[0].id, open: !!boxes[0].openedAt }
}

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

export const REPLY_CLOSED_MESSAGE = '답장은 마감됐어요'

// The insert policy refuses a reply from react_deadline_at on (BE-11); the page may have been open across it.
export const replyFailureMessage = (e: unknown): string =>
  isUniqueViolation(e) ? '이미 답장했어요' : isPermissionDenied(e) ? REPLY_CLOSED_MESSAGE : SAVE_FAILURE_MESSAGE.failed

// What a tap on a report reason came to. already: this account reported the box before, now or in an earlier visit.
export type ReportOutcome = 'reported' | 'already' | 'rate_limited' | 'not_recipient' | 'not_opened_yet'

export const REPORT_MESSAGE: Record<ReportOutcome | 'failed', string> = {
  reported: '신고했어요',
  already: '이미 신고했어요',
  rate_limited: '잠시 후 다시 시도해 주세요',
  not_recipient: '내 선물이 아니에요',
  not_opened_yet: '개봉한 뒤에 신고할 수 있어요',
  failed: '신고하지 못했어요. 잠시 후 다시 시도해 주세요',
}

// Once a report is in, the button gives way to the note: a second one could only be refused.
export const reportSettled = (outcome: ReportOutcome | 'failed' | null): outcome is 'reported' | 'already' =>
  outcome === 'reported' || outcome === 'already'

// The countdown in days, hours, minutes and seconds, from the whole hours useCountdown counts.
export const countdownParts = ({ h, m, s }: { h: number; m: number; s: number }): [value: string, unit: string][] => {
  const two = (n: number) => String(n).padStart(2, '0')
  return [
    [String(Math.floor(h / 24)), '일'],
    [two(h % 24), '시간'],
    [two(m), '분'],
    [two(s), '초'],
  ]
}

export type GiftContentTab = 'letter' | 'photo' | 'music'

export const GIFT_CONTENT_LABEL: Record<GiftContentTab, string> = {
  letter: '편지',
  photo: '사진',
  music: '음악',
}

export function giftContentTabs(gift: Pick<OpenedGift, 'letter' | 'photoPaths' | 'youtubeId'>): GiftContentTab[] {
  const tabs: GiftContentTab[] = []
  if (gift.letter) tabs.push('letter')
  if (gift.photoPaths.length > 0) tabs.push('photo')
  if (gift.youtubeId) tabs.push('music')
  return tabs
}

export function stepGiftTab(tabs: readonly GiftContentTab[], current: GiftContentTab, delta: -1 | 1): GiftContentTab {
  if (tabs.length === 0) return current
  const idx = tabs.indexOf(current)
  const next = ((idx < 0 ? 0 : idx) + delta + tabs.length) % tabs.length
  return tabs[next]
}

export type OpenGroup<B extends { groupId: string } = { groupId: string }> = {
  id: string
  name: string
  boxes: B[]
  undelivered: boolean
}

export function buildOpenGroups<B extends { groupId: string }>(
  myGroups: { id: string; name: string }[],
  boxes: B[],
  undeliveredGroupIds: ReadonlySet<string>,
  focusGroupId?: string | null,
): OpenGroup<B>[] {
  const byGroup = new Map<string, B[]>()
  for (const box of boxes) {
    const list = byGroup.get(box.groupId)
    if (list) list.push(box)
    else byGroup.set(box.groupId, [box])
  }
  const withBoxes: OpenGroup<B>[] = []
  const withoutBoxes: OpenGroup<B>[] = []
  for (const g of myGroups) {
    const groupBoxes = byGroup.get(g.id) ?? []
    const entry: OpenGroup<B> = {
      id: g.id,
      name: g.name,
      boxes: groupBoxes,
      undelivered: undeliveredGroupIds.has(g.id),
    }
    if (groupBoxes.length > 0) withBoxes.push(entry)
    else withoutBoxes.push(entry)
  }
  const prioritize = (list: OpenGroup<B>[]) => {
    if (!focusGroupId) return list
    const idx = list.findIndex((g) => g.id === focusGroupId)
    return idx > 0 ? [list[idx], ...list.slice(0, idx), ...list.slice(idx + 1)] : list
  }
  return [...prioritize(withBoxes), ...prioritize(withoutBoxes)]
}
