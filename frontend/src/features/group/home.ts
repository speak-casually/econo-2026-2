import { errorCode, isInvalidUuid } from '../../lib/errors'
import { PENDING_TABLE_MISSING, pendingFrom } from '../../lib/pending'
import { supabase } from '../../lib/supabase'
import type { Phase } from '../../lib/time'
import { giftFaceUrls } from '../gift/api'
import { parseFaces, parseSize, spotFrom, type Spot } from '../gift/boxShape'
import { parseStickers, type BoxArt } from '../gift/gift'

export type Member = { userId: string; nickname: string; avatarPath: string | null }

export type Group = { id: string; name: string; inviteCode: string; allManito: boolean; members: Member[] }

export type GroupSummary = { id: string; name: string }

// Members only: the my page never shows how many gifts anyone got.
export type MyGroup = GroupSummary & { memberCount: number }

// A box I sent, from gift_box_contents (which its sender can always read) joined to its outside.
export type SentBox = { id: string; groupId: string; kind: 'designated' | 'manito'; recipientId: string | null }

export type Draw = { undeliveredBoxIds: string[] }

// The group home map's look in one place. The designer's Santa or fairy version replaces these classes,
// or replaces the grid in GroupHomePage when the map stops being a grid.
export const GROUP_MAP = {
  house: 'text-5xl',
}

export const findMySentBox = (sent: SentBox[], groupId: string, recipientId: string): string | null =>
  sent.find((b) => b.groupId === groupId && b.kind === 'designated' && b.recipientId === recipientId)?.id ?? null

export const findMyManitoBox = (sent: SentBox[], groupId: string): string | null =>
  sent.find((b) => b.groupId === groupId && b.kind === 'manito')?.id ?? null

// Members of this group I sent a box to, my drawn manito included.
export const sentToMembers = (sent: SentBox[], group: Group): Member[] =>
  group.members.filter((m) => sent.some((b) => b.groupId === group.id && b.recipientId === m.userId))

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
    ? { label: '이미 선물을 놓았어요 · 수정하기', to: `/groups/${groupId}/gifts/${sentBoxId}/edit?to=${ownerId}` }
    : { label: '선물 상자 만들기', to: `/groups/${groupId}/gifts/new?to=${ownerId}` }
}

// myGroups is null when signed out; sign-in then comes back to here.
export function myGroupsTarget(myGroups: GroupSummary[] | null, here: string): string {
  if (!myGroups) return `/login?returnTo=${encodeURIComponent(here)}`
  if (myGroups.length === 0) return '/groups/new'
  if (myGroups.length === 1) return `/groups/${myGroups[0].id}`
  return '/me'
}

// null when the group does not exist or I am not a member: RLS returns no row in both cases.
export async function fetchGroup(groupId: string): Promise<Group | null> {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, invite_code, all_manito, group_members(user_id, joined_at, profiles(nickname, avatar_path))')
    .eq('id', groupId)
    .order('joined_at', { referencedTable: 'group_members' })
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

export async function fetchMyGroups(userId: string): Promise<MyGroup[]> {
  const { data, error } = await supabase
    .from('group_members')
    .select('group_id, groups(name, group_members(count))')
    .eq('user_id', userId)
    .order('joined_at')
  if (error) throw error
  return data.map((m) => ({ id: m.group_id, name: m.groups.name, memberCount: m.groups.group_members[0]?.count ?? 0 }))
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
// spot is null until its sender picks a place; the house then lays it out.
export type BoxLook = BoxArt & { id: string; spot: Spot | null; openedAt: string | null }

const BOX_COLUMNS = 'id, box_color, ribbon_color, stickers, opened_at, size_w, size_d, size_h, faces, spot_x, spot_y'

type BoxRow = {
  id: string
  box_color: string
  ribbon_color: string
  stickers: unknown
  opened_at: string | null
  size_w: number
  size_d: number
  size_h: number
  faces: unknown
  spot_x: number | null
  spot_y: number | null
}

const boxLook = (b: BoxRow): BoxLook => ({
  id: b.id,
  boxColor: b.box_color,
  ribbonColor: b.ribbon_color,
  stickers: parseStickers(b.stickers),
  size: parseSize({ w: b.size_w, d: b.size_d, h: b.size_h }),
  faces: giftFaceUrls(parseFaces(b.faces)),
  spot: spotFrom(b.spot_x, b.spot_y),
  openedAt: b.opened_at,
})

export async function fetchReceivedBoxes(groupId: string, recipientId: string): Promise<BoxLook[]> {
  const { data, error } = await supabase
    .from('gift_boxes')
    .select(BOX_COLUMNS)
    .eq('group_id', groupId)
    .eq('recipient_id', recipientId)
    .order('created_at')
  if (error) throw error
  return data.map(boxLook)
}

// Every box in the group, whoever it is for: the plaza piles them all under one tree.
export async function fetchGroupBoxes(groupId: string): Promise<BoxLook[]> {
  const { data, error } = await supabase.from('gift_boxes').select(BOX_COLUMNS).eq('group_id', groupId).order('created_at')
  if (error) throw error
  return data.map(boxLook)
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
