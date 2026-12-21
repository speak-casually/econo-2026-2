import { isTimedOut, NOT_OPEN_MESSAGE, raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { countChars } from '../../lib/text'
import type { GiftBoxInput } from '../gift/gift'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'

export const GROUP_NAME_MAX = 20

// BE-06's member limit, the creator included.
export const GROUP_MEMBER_MAX = 100

export type GroupNameProblem = 'empty' | 'too_long'

export function validateGroupName(raw: string): GroupNameProblem | null {
  const name = raw.trim()
  if (!name) return 'empty'
  return countChars(name) > GROUP_NAME_MAX ? 'too_long' : null
}

export const inviteUrl = (origin: string, code: string): string => `${origin}/g/${code}`

// 'closed' swaps the form for the closed screen, so it has no message.
export type CreateFailure = 'closed' | 'service_not_open' | 'timed_out' | 'failed'

export function createFailure(e: unknown): CreateFailure {
  const code = raisedMessage(e)
  if (code === 'deadline_passed') return 'closed'
  if (isTimedOut(e)) return 'timed_out'
  return code === 'service_not_open' ? code : 'failed'
}

export const CREATE_FAILURE_MESSAGE: Record<Exclude<CreateFailure, 'closed'>, string> = {
  service_not_open: NOT_OPEN_MESSAGE,
  timed_out: '그룹이 만들어졌을 수도 있어요. 다시 만들기 전에 내 그룹을 확인해 주세요',
  failed: SAVE_FAILURE_MESSAGE.failed,
}

export type JoinFailure = 'group_full' | 'deadline_passed' | 'invite_not_found' | 'service_not_open' | 'failed'

export function joinFailure(e: unknown): JoinFailure {
  const code = raisedMessage(e)
  return code === 'group_full' ||
    code === 'deadline_passed' ||
    code === 'invite_not_found' ||
    code === 'service_not_open'
    ? code
    : 'failed'
}

export const JOIN_FAILURE_MESSAGE: Record<JoinFailure, string> = {
  group_full: '가득 찼어요',
  deadline_passed: '아쉽지만 선물을 주고받는 시간이 끝났어요',
  invite_not_found: '초대 링크를 찾을 수 없어요',
  service_not_open: NOT_OPEN_MESSAGE,
  failed: SAVE_FAILURE_MESSAGE.failed,
}

// Set when this tab leaves for login from 참여하기, so only that trip joins on return, not a shared ?join=1 link.
const PENDING_JOIN = 'pendingJoin'

export const rememberPendingJoin = (code: string): void => sessionStorage.setItem(PENDING_JOIN, code)

// Used up on the first look, whatever it held.
export function takePendingJoin(code: string): boolean {
  const pending = sessionStorage.getItem(PENDING_JOIN)
  sessionStorage.removeItem(PENDING_JOIN)
  return pending === code
}

export type CreatedGroup = { groupId: string; inviteCode: string }

export async function createGroup(name: string, allManito: boolean, manitoBox?: GiftBoxInput): Promise<CreatedGroup> {
  const { data, error } = await supabase.rpc('create_group', {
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
  const { data, error } = await supabase.rpc('get_invite', { p_code: code })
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
  const { data, error } = await supabase.rpc('join_group', { p_code: code, p_manito_box: manitoBox })
  if (error) throw error
  return data
}
