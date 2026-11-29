import { errorMessage } from '../../lib/errors'
import { pendingRpc } from '../../lib/pending'
import { countChars } from '../../lib/text'
import type { GiftBoxInput } from '../gift/gift'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'

export const GROUP_NAME_MAX = 20

// BE-06's member limit, the creator included.
export const GROUP_MEMBER_MAX = 30

export type GroupNameProblem = 'empty' | 'too_long'

export function validateGroupName(raw: string): GroupNameProblem | null {
  const name = raw.trim()
  if (!name) return 'empty'
  return countChars(name) > GROUP_NAME_MAX ? 'too_long' : null
}

export const inviteUrl = (origin: string, code: string): string => `${origin}/g/${code}`

export type CreateFailure = 'closed' | 'failed'

export const createFailure = (e: unknown): CreateFailure =>
  errorMessage(e) === 'deadline_passed' ? 'closed' : 'failed'

export const CREATE_FAILURE_MESSAGE: Record<CreateFailure, string> = {
  closed: '마감됐어요',
  failed: SAVE_FAILURE_MESSAGE.failed,
}

export type JoinFailure = 'group_full' | 'deadline_passed' | 'invite_not_found' | 'failed'

export function joinFailure(e: unknown): JoinFailure {
  const code = errorMessage(e)
  return code === 'group_full' || code === 'deadline_passed' || code === 'invite_not_found' ? code : 'failed'
}

export const JOIN_FAILURE_MESSAGE: Record<JoinFailure, string> = {
  group_full: '정원이 다 찼어요',
  deadline_passed: '참여가 마감됐어요',
  invite_not_found: '초대 링크를 찾을 수 없어요',
  failed: SAVE_FAILURE_MESSAGE.failed,
}

export type CreatedGroup = { groupId: string; inviteCode: string }

export async function createGroup(name: string, allManito: boolean, manitoBox?: GiftBoxInput): Promise<CreatedGroup> {
  const { data, error } = await pendingRpc('create_group', {
    p_name: name.trim(),
    p_all_manito: allManito,
    p_manito_box: manitoBox,
  })
  if (error) throw error
  return { groupId: data[0].group_id, inviteCode: data[0].invite_code }
}

// groupId is set only when the caller is already a member.
export type Invite = { groupId: string | null; name: string; memberCount: number; allManito: boolean }

export async function fetchInvite(code: string): Promise<Invite | null> {
  const { data, error } = await pendingRpc('get_invite', { p_code: code })
  if (error) throw error
  const row = data[0]
  if (!row) return null
  return {
    groupId: row.is_member ? row.group_id : null,
    name: row.name,
    memberCount: row.member_count,
    allManito: row.all_manito,
  }
}

export async function joinGroup(code: string, manitoBox?: GiftBoxInput): Promise<string> {
  const { data, error } = await pendingRpc('join_group', { p_code: code, p_manito_box: manitoBox })
  if (error) throw error
  return data
}
