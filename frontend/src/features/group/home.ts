import { isInvalidUuid, raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { phaseAt, type Phase } from '../../lib/time'
import { frontFace } from '../gift/api'
import { parseStickers, type GiftSticker } from '../gift/gift'

export type Member = { userId: string; nickname: string; avatarPath: string | null }

// The group's newest round: the gifts sent until openAt, opened together then. undelivered: the manito boxes the draw
// found no one for, null until the draw.
export type Round = { id: string; openAt: Date; undelivered: string[] | null }

// round is null until the leader sets the first open date.
export type Group = { id: string; name: string; inviteCode: string; allManito: boolean; members: Member[]; round: Round | null }

export type GroupSummary = { id: string; name: string }

// Members only: the my page never shows how many gifts anyone got.
export type MyGroup = GroupSummary & { memberCount: number; openAt: Date | null }

// A box I sent in one round, from gift_box_contents (which its sender can always read) joined to its outside.
export type SentBox = { id: string; kind: 'designated' | 'manito'; recipientId: string | null }

export const findMySentBox = (sent: SentBox[], recipientId: string): string | null =>
  sent.find((b) => b.kind === 'designated' && b.recipientId === recipientId)?.id ?? null

export const findMyManitoBox = (sent: SentBox[]): string | null => sent.find((b) => b.kind === 'manito')?.id ?? null

// The houses I put a designated box at. My manito is left out: the dot has to agree with the house's own button.
export const sentHouseIds = (sent: SentBox[]): string[] =>
  sent.flatMap((b) => (b.kind === 'designated' && b.recipientId ? [b.recipientId] : []))

// Who a new gift can be given to: every member but me. sent marks a member I already placed a box for, who can
// take no second one from me (BE-07).
export type GiftCandidate = { member: Member; sent: boolean }

export const giftCandidates = (sent: SentBox[], group: Group, me: string): GiftCandidate[] =>
  group.members.filter((m) => m.userId !== me).map((member) => ({ member, sent: !!findMySentBox(sent, member.userId) }))

export const isUndelivered = (round: Round | null, myManitoBoxId: string | null): boolean =>
  !!myManitoBoxId && !!round?.undelivered?.includes(myManitoBoxId)

export type HomeAction = { label: string; to: string }

// The one thing to do on the group home, besides setting the date. null while there is no date.
export function homeAction(phase: Phase, groupId: string, myManitoBoxId: string | null): HomeAction | null {
  switch (phase) {
    case 'none':
      return null
    case 'gifting':
      return myManitoBoxId
        ? { label: '🎁 마니또 선물 수정하기', to: `/groups/${groupId}/gifts/${myManitoBoxId}/edit` }
        : { label: '🎁 마니또 선물 보내기', to: `/groups/${groupId}/gifts/new` }
    case 'opened':
      return { label: '선물 열기', to: `/groups/${groupId}/open` }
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
): HomeAction | null {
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
// The first member to load a round that has opened draws its manito gifts (draw_round), so every screen loads the group
// before its boxes.
export async function fetchGroup(groupId: string): Promise<Group | null> {
  const group = await readGroup(groupId)
  const round = group?.round
  if (!round || round.undelivered || phaseAt(round.openAt, new Date()) !== 'opened') return group
  const { error } = await supabase.rpc('draw_round', { p_round_id: round.id })
  if (!error) return readGroup(groupId)
  // This device's clock runs ahead of the server's.
  if (raisedMessage(error) === 'not_opened_yet') return group
  throw error
}

async function readGroup(groupId: string): Promise<Group | null> {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, invite_code, all_manito, group_members(user_id, profiles(nickname, avatar_path)), gift_rounds(id, open_at, draws(undelivered_box_ids))')
    .eq('id', groupId)
    .order('open_at', { referencedTable: 'gift_rounds', ascending: false })
    .limit(1, { referencedTable: 'gift_rounds' })
    // joined_at is not readable: with the public upload time of a box drawing it names the manito sender.
    // Rows come back in join order unless asked, so ask for an order that says nothing about when anyone joined.
    .order('user_id', { referencedTable: 'group_members' })
    .maybeSingle()
  if (isInvalidUuid(error)) return null
  if (error) throw error
  if (!data) return null
  const round = data.gift_rounds[0]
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
    round: round ? { id: round.id, openAt: new Date(round.open_at), undelivered: round.draws[0]?.undelivered_box_ids ?? null } : null,
  }
}

// The member who may set the open date: joined_at is not readable, so only the server can tell. null in a group I am not in.
export async function fetchLeaderId(groupId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('group_leader', { p_group_id: groupId }, { get: true })
  if (isInvalidUuid(error)) return null
  if (error) throw error
  return data
}

// Moves the round's date while it is preparing (round), or starts the next one (null).
export async function setOpenDate(groupId: string, openAt: Date, round: Round | null): Promise<Round> {
  const { data, error } = await supabase.rpc('set_open_date', {
    p_group_id: groupId,
    p_open_at: openAt.toISOString(),
    p_round_id: round?.id,
  })
  if (error) throw error
  return { id: data, openAt, undelivered: null }
}

// By name: the ids are random and joined_at is not readable, so no other order would mean anything to the reader.
export async function fetchMyGroups(userId: string): Promise<MyGroup[]> {
  const { data, error } = await supabase
    .from('group_members')
    // The embedded group_members(count) is refused (42501) under the column grants on group_members; count the ids.
    .select('group_id, groups(name, group_members(user_id), gift_rounds(open_at))')
    .eq('user_id', userId)
    // Keeps groups of the same name in a steady order.
    .order('group_id')
  if (error) throw error
  return data
    .map((m) => {
      const dates = m.groups.gift_rounds.map((r) => Date.parse(r.open_at))
      return { id: m.group_id, name: m.groups.name, memberCount: m.groups.group_members.length, openAt: dates.length ? new Date(Math.max(...dates)) : null }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }))
}

export async function fetchSentBoxes(roundId: string, userId: string): Promise<SentBox[]> {
  const { data, error } = await supabase
    .from('gift_box_contents')
    // inner: only this round's, and a box whose outside RLS hides from me is left out.
    .select('box_id, gift_boxes!inner(kind, recipient_id)')
    .eq('sender_id', userId)
    .eq('gift_boxes.round_id', roundId)
  if (error) throw error
  return data.map(({ box_id, gift_boxes: box }) => ({
    id: box_id,
    // The table's check constraint allows only these two kinds.
    kind: box.kind === 'manito' ? 'manito' : 'designated',
    recipientId: box.recipient_id,
  }))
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

export async function fetchReceivedBoxes(roundId: string, recipientId: string): Promise<BoxLook[]> {
  const { data, error } = await supabase
    .from('gift_boxes')
    .select(`${BOX_LOOK}, faces`)
    .eq('round_id', roundId)
    .eq('recipient_id', recipientId)
    // created_at is not readable: it equals the sender's joined_at in an all-manito group (BE-02).
    .order('id')
  if (isInvalidUuid(error)) return []
  if (error) throw error
  return data.map(boxLook)
}

// Every box of the round that has a recipient and that I may see, by recipient, for the houses on the map.
// Everyone can give to everyone, so a full group can hold thousands, and the server cuts an answer off at 1000 rows
// without saying so: read on until a page comes back short.
export async function fetchGroupBoxes(roundId: string): Promise<Record<string, BoxLook[]>> {
  const byHouse: Record<string, BoxLook[]> = {}
  for (let from = 0; ; from += BOX_PAGE) {
    const { data, error } = await supabase
      .from('gift_boxes')
      .select(`recipient_id, ${BOX_LOOK}`)
      .eq('round_id', roundId)
      .not('recipient_id', 'is', null)
      .order('id')
      .range(from, from + BOX_PAGE - 1)
    if (error) throw error
    for (const b of data) if (b.recipient_id) (byHouse[b.recipient_id] ??= []).push(boxLook(b))
    if (data.length < BOX_PAGE) return byHouse
  }
}

// The open page, starting on this box and opening it (see startingBox).
export const openBoxHref = (groupId: string, boxId: string): string => `/groups/${groupId}/open?box=${encodeURIComponent(boxId)}`
