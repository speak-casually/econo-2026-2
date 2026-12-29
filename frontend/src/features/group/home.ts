import { errorCode, isInvalidUuid } from '../../lib/errors'
import { PENDING_TABLE_MISSING, pendingFrom } from '../../lib/pending'
import { supabase } from '../../lib/supabase'
import type { Phase } from '../../lib/time'
import { frontFace } from '../gift/api'
import { parseStickers, type GiftSticker } from '../gift/gift'

export type Member = { userId: string; nickname: string; avatarPath: string | null }

export type Group = { id: string; name: string; inviteCode: string; allManito: boolean; members: Member[] }

export type GroupSummary = { id: string; name: string }

// Members only: the my page never shows how many gifts anyone got.
export type MyGroup = GroupSummary & { memberCount: number }

// A box I sent, from gift_box_contents (which its sender can always read) joined to its outside.
export type SentBox = { id: string; groupId: string; kind: 'designated' | 'manito'; recipientId: string | null }

export type Draw = { undeliveredBoxIds: string[] }

export const findMySentBox = (sent: SentBox[], groupId: string, recipientId: string): string | null =>
  sent.find((b) => b.groupId === groupId && b.kind === 'designated' && b.recipientId === recipientId)?.id ?? null

export const findMyManitoBox = (sent: SentBox[], groupId: string): string | null =>
  sent.find((b) => b.groupId === groupId && b.kind === 'manito')?.id ?? null

// The houses I put a designated box at. My manito is left out: the dot has to agree with the house's own button.
export const sentHouseIds = (sent: SentBox[], groupId: string): string[] =>
  sent.flatMap((b) => (b.groupId === groupId && b.kind === 'designated' && b.recipientId ? [b.recipientId] : []))

// Members of this group I sent a box to, my drawn manito included.
export const sentToMembers = (sent: SentBox[], group: Group): Member[] =>
  group.members.filter((m) => sent.some((b) => b.groupId === group.id && b.recipientId === m.userId))

// Who a new gift can be given to: every member but me. sent marks a member I already placed a box for, who can
// take no second one from me (BE-07).
export type GiftCandidate = { member: Member; sent: boolean }

export const giftCandidates = (sent: SentBox[], group: Group, me: string): GiftCandidate[] =>
  group.members.filter((m) => m.userId !== me).map((member) => ({ member, sent: !!findMySentBox(sent, group.id, member.userId) }))

// draw is null until the backend runs the draw for this group.
export const isUndelivered = (draw: Draw | null, myManitoBoxId: string | null): boolean =>
  !!draw && !!myManitoBoxId && draw.undeliveredBoxIds.includes(myManitoBoxId)

export type HomeAction = { kind: 'link'; label: string; to: string } | { kind: 'invite' }

export function homeActions(phase: Phase, groupId: string, myManitoBoxId: string | null): HomeAction[] {
  switch (phase) {
    case 'gifting':
      return [
        myManitoBoxId
          ? { kind: 'link', label: '🎁 마니또 선물 수정하기', to: `/groups/${groupId}/gifts/${myManitoBoxId}/edit` }
          : { kind: 'link', label: '🎁 마니또 선물 보내기', to: `/groups/${groupId}/gifts/new` },
        { kind: 'invite' },
      ]
    case 'waiting':
      return []
    case 'opened':
      return [{ kind: 'link', label: '선물 열기', to: `/groups/${groupId}/open` }]
  }
}

export const houseHref = (groupId: string, userId: string) => `/groups/${groupId}/members/${userId}`

// null in my own house and once gifts can no longer change.
export function houseAction(
  phase: Phase,
  groupId: string,
  ownerId: string,
  me: string,
  sentBoxId: string | null,
): { label: string; to: string } | null {
  if (ownerId === me || phase !== 'gifting') return null
  return sentBoxId
    ? { label: '이미 선물을 놓았어요 · 수정하기', to: `/groups/${groupId}/gifts/${sentBoxId}/edit` }
    : { label: '선물 상자 만들기', to: `/groups/${groupId}/gifts/new?to=${ownerId}` }
}

// myGroups is null when signed out.
// My groups, kept between screens: the 그룹 tab reads it to go straight to the right screen.
export const myGroupsKey = (userId: string) => `groups:${userId}`

export function myGroupsTarget(myGroups: GroupSummary[]): string {
  return myGroups.length ? `/groups/${myGroups[0].id}` : '/groups/new'
}

// The group seen last on this device, per account. The 그룹 tab opens it without asking for my groups first.
const lastGroupKey = (userId: string) => `lastGroup:${userId}`

// Storage can throw in private modes; the 그룹 tab then opens the first group.
export function lastGroupId(userId: string): string | null {
  try {
    return localStorage.getItem(lastGroupKey(userId))
  } catch {
    return null
  }
}

export function rememberGroup(userId: string, groupId: string): void {
  try {
    localStorage.setItem(lastGroupKey(userId), groupId)
  } catch {
    // See lastGroupId.
  }
}

// For a group that turned out to be gone, so the next tap on the 그룹 tab finds another one.
export function forgetGroup(userId: string, groupId: string): void {
  if (lastGroupId(userId) === groupId) localStorage.removeItem(lastGroupKey(userId))
}

// null when the group does not exist or I am not a member: RLS returns no row in both cases.
export async function fetchGroup(groupId: string): Promise<Group | null> {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, invite_code, all_manito, group_members(user_id, profiles(nickname, avatar_path))')
    .eq('id', groupId)
    // joined_at is not readable: with the public upload time of a box drawing it names the manito sender.
    // Rows come back in join order unless asked, so ask for an order that says nothing about when anyone joined.
    .order('user_id', { referencedTable: 'group_members' })
    .maybeSingle()
  if (isInvalidUuid(error)) return null
  if (error) throw error
  if (!data) return null
  return {
    id: data.id,
    name: data.name,
    inviteCode: data.invite_code,
    allManito: data.all_manito,
    members: data.group_members.map((m) => ({
      userId: m.user_id,
      nickname: m.profiles.nickname,
      avatarPath: m.profiles.avatar_path,
    })),
  }
}

// By name: the ids are random and joined_at is not readable, so no other order would mean anything to the reader.
export async function fetchMyGroups(userId: string): Promise<MyGroup[]> {
  const { data, error } = await supabase
    .from('group_members')
    // The embedded group_members(count) is refused (42501) under the column grants on group_members; count the ids.
    .select('group_id, groups(name, group_members(user_id))')
    .eq('user_id', userId)
    // Keeps groups of the same name in a steady order.
    .order('group_id')
  if (error) throw error
  return data
    .map((m) => ({ id: m.group_id, name: m.groups.name, memberCount: m.groups.group_members.length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }))
}

export async function fetchSentBoxes(userId: string): Promise<SentBox[]> {
  const { data, error } = await supabase
    .from('gift_box_contents')
    .select('box_id, gift_boxes(group_id, kind, recipient_id)')
    .eq('sender_id', userId)
  if (error) throw error
  // The outside comes back null when RLS hides it from me; skip that box rather than fail the whole home.
  return data.flatMap(({ box_id, gift_boxes: box }) =>
    box
      ? [
          {
            id: box_id,
            groupId: box.group_id,
            // The table's check constraint allows only these two kinds.
            kind: box.kind === 'manito' ? ('manito' as const) : ('designated' as const),
            recipientId: box.recipient_id,
          },
        ]
      : [],
  )
}

// The outside only: the sender and the contents stay locked (BE-02). openedAt is set once its recipient opens it.
// face is the path of the drawing on the wrapping, read only where a box is drawn large enough to show it.
export type BoxLook = {
  id: string
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  face: string | null
  openedAt: string | null
}

const BOX_PAGE = 1000
const BOX_LOOK = 'id, box_color, ribbon_color, stickers, opened_at'

const boxLook = (b: {
  id: string
  box_color: string
  ribbon_color: string
  stickers: unknown
  faces?: unknown
  opened_at: string | null
}): BoxLook => ({
  id: b.id,
  boxColor: b.box_color,
  ribbonColor: b.ribbon_color,
  stickers: parseStickers(b.stickers),
  face: frontFace(b.faces),
  openedAt: b.opened_at,
})

export async function fetchReceivedBoxes(groupId: string, recipientId: string): Promise<BoxLook[]> {
  const { data, error } = await supabase
    .from('gift_boxes')
    .select(`${BOX_LOOK}, faces`)
    .eq('group_id', groupId)
    .eq('recipient_id', recipientId)
    // created_at is not readable: it equals the sender's joined_at in an all-manito group (BE-02).
    .order('id')
  if (isInvalidUuid(error)) return []
  if (error) throw error
  return data.map(boxLook)
}

// Every box in the group that has a recipient and that I may see, by recipient, for the houses on the map.
// Everyone can give to everyone, so a full group can hold thousands, and the server cuts an answer off at 1000 rows
// without saying so: read on until a page comes back short.
export async function fetchGroupBoxes(groupId: string): Promise<Record<string, BoxLook[]>> {
  const byHouse: Record<string, BoxLook[]> = {}
  for (let from = 0; ; from += BOX_PAGE) {
    const { data, error } = await supabase
      .from('gift_boxes')
      .select(`recipient_id, ${BOX_LOOK}`)
      .eq('group_id', groupId)
      .not('recipient_id', 'is', null)
      .order('id')
      .range(from, from + BOX_PAGE - 1)
    if (isInvalidUuid(error)) return {}
    if (error) throw error
    for (const b of data) if (b.recipient_id) (byHouse[b.recipient_id] ??= []).push(boxLook(b))
    if (data.length < BOX_PAGE) return byHouse
  }
}

export async function fetchDraw(groupId: string): Promise<Draw | null> {
  const { data, error } = await pendingFrom('draws')
    .select('undelivered_box_ids')
    .eq('group_id', groupId)
    .maybeSingle()
  // ponytail: until BE-10 creates draws, PostgREST answers 404 PGRST205. Read that as "no draw yet" so group
  // home still loads; delete this line with the PendingTables entry.
  if (errorCode(error) === PENDING_TABLE_MISSING) return null
  if (isInvalidUuid(error)) return null
  if (error) throw error
  return data && { undeliveredBoxIds: data.undelivered_box_ids }
}

export async function fetchDraws(): Promise<Record<string, Draw>> {
  const { data, error } = await pendingFrom('draws').select('group_id, undelivered_box_ids')
  if (errorCode(error) === PENDING_TABLE_MISSING) return {}
  if (error) throw error
  return Object.fromEntries(data.map((d) => [d.group_id, { undeliveredBoxIds: d.undelivered_box_ids }]))
}

// The open page, starting on this box and opening it (see startingBox).
export const openBoxHref = (groupId: string, boxId: string): string => `/groups/${groupId}/open?box=${encodeURIComponent(boxId)}`
