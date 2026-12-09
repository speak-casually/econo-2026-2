import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/auth'
import {
  fetchDraw,
  fetchGroupBoxes,
  fetchGroup,
  fetchMyGroups,
  fetchSentBoxes,
  findMyManitoBox,
  findMySentBox,
  GROUP_MAP,
  homeActions,
  houseAction,
  isUndelivered,
  type BoxLook,
  type Draw,
  type Group,
  type GroupSummary,
  type Member,
} from '../features/group/home'
import { GroupPlaza } from '../features/group/GroupPlaza'
import { EMPTY_TREE, fetchGroupTrees, type TreeDecor } from '../features/group/houseTree'
import { HouseTree } from '../features/group/HouseTree'
import { TreeDecorator } from '../features/group/TreeDecorator'
import { usePlazaLive } from '../features/group/usePlazaLive'
import { InviteSheet } from '../features/group/InviteSheet'
import { CalendarButton } from '../features/notify/CalendarButton'
import { fetchNotifyFallback, useNotifySheet, type NotifyFallback } from '../features/notify/notify'
import { Avatar } from '../features/tree/Avatar'
import { dDayLabel, fetchAppConfig, formatKst, msUntilNextKstDay, nextPhaseChange, phaseAt, type Phase, type PhaseTimes } from '../lib/time'

export type GroupHome = {
  group: Group
  myGroups: GroupSummary[]
  myManitoBoxId: string | null
  draw: Draw | null
  deadlineAt: Date
  openAt: Date
  notifyFallback: NotifyFallback
  boxes: BoxLook[]
  trees: Map<string, TreeDecor>
}

export type House = {
  group: Group
  // null when the user in the URL is not in this group.
  owner: Member | null
  // null when the trees could not be read: an empty tree here could be saved over the real one.
  tree: TreeDecor | null
  sentBoxId: string | null
  deadlineAt: Date
  openAt: Date
}

// Trees that fail to load must not block the plaza; null tells the caller they are unknown, not empty.
const loadTrees = (groupId: string): Promise<Map<string, TreeDecor> | null> =>
  fetchGroupTrees(groupId).catch((e) => {
    console.error('group trees load failed', e)
    return null
  })

// Both loaders return null when I am not a member of the group.
export async function loadGroupHome(groupId: string, me: string): Promise<GroupHome | null> {
  const [config, group, myGroups, sent, draw, notifyFallback, boxes, trees] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchMyGroups(me),
    fetchSentBoxes(me),
    fetchDraw(groupId),
    // The banner is a hint, so failing to read the channel leaves the calendar button and still loads the group.
    fetchNotifyFallback(me).catch((e): NotifyFallback => {
      console.error('notify fallback load failed', e)
      return null
    }),
    fetchGroupBoxes(groupId),
    loadTrees(groupId),
  ])
  if (!group) return null
  return {
    group,
    myGroups,
    myManitoBoxId: findMyManitoBox(sent, groupId),
    draw,
    deadlineAt: config.deadlineAt,
    openAt: config.openAt,
    notifyFallback,
    boxes,
    trees: trees ?? new Map(),
  }
}

async function loadHouse(groupId: string, userId: string, me: string): Promise<House | null> {
  const [config, group, sent, trees] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchSentBoxes(me),
    loadTrees(groupId),
  ])
  if (!group) return null
  const owner = group.members.find((m) => m.userId === userId) ?? null
  return {
    group,
    owner,
    tree: trees && (trees.get(userId) ?? EMPTY_TREE),
    sentBoxId: findMySentBox(sent, groupId, userId),
    deadlineAt: config.deadlineAt,
    openAt: config.openAt,
  }
}

export function GroupHomePage() {
  const { groupId = '' } = useParams()
  const me = useAuth().profile?.id
  if (!me) return null
  return (
    <GroupLoader key={groupId} load={() => loadGroupHome(groupId, me)}>
      {(home) => <GroupHomeView home={home} me={me} />}
    </GroupLoader>
  )
}

export function HousePage() {
  const { groupId = '', userId = '' } = useParams()
  const me = useAuth().profile?.id
  if (!me) return null
  return (
    <GroupLoader key={`${groupId}:${userId}`} load={() => loadHouse(groupId, userId, me)}>
      {(house) => <HouseView house={house} me={me} />}
    </GroupLoader>
  )
}

type Load<T> = { status: 'loading' } | { status: 'error' } | { status: 'not_member' } | { status: 'ready'; data: T }

// Callers key it by the URL params, so a new group or house starts from loading. load returns null when I am
// not a member of the group.
export function GroupLoader<T>({ load, children }: { load(): Promise<T | null>; children(data: T): ReactNode }) {
  const [state, setState] = useState<Load<T>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const loadNow = useEffectEvent(load)

  useEffect(() => {
    let stale = false
    loadNow().then(
      (data) => !stale && setState(data === null ? { status: 'not_member' } : { status: 'ready', data }),
      (e) => {
        console.error('group load failed', e)
        if (!stale) setState({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [attempt])

  switch (state.status) {
    case 'loading':
      return <p className="px-4 py-16 text-center text-muted">불러오는 중이에요</p>
    case 'error':
      return (
        <main className="flex flex-col items-center gap-3 px-4 py-16">
          <p>그룹을 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="rounded-lg border px-4 py-2"
          >
            다시 시도
          </button>
        </main>
      )
    case 'not_member':
      return (
        <main className="flex flex-col items-center gap-4 px-4 py-16">
          <p>이 그룹의 멤버가 아니에요</p>
          <Link to="/" className="rounded-lg border px-4 py-2">
            홈으로
          </Link>
        </main>
      )
    case 'ready':
      return children(state.data)
  }
}

// Re-renders when the deadline or open_at passes, so a screen left open drops the gift and invite buttons on time.
function usePhase(times: PhaseTimes): Phase {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const next = nextPhaseChange(times, now)
    if (!next) return
    // setTimeout overflows past ~24.8 days; waking early just schedules again.
    const timer = setTimeout(() => setNow(new Date()), Math.min(next.getTime() - now.getTime(), 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [times, now])
  return phaseAt(times, now)
}

type Sheet = 'invite' | 'members' | null

export function GroupHomeView({ home, me }: { home: GroupHome; me: string }) {
  const { group } = home
  const phase = usePhase(home)
  const [sheet, setSheet] = useState<Sheet>(null)
  // Recomputed at KST midnight so D-n moves on while the page stays open, as the home chip does.
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setToday(new Date()), msUntilNextKstDay(today))
    return () => clearTimeout(timer)
  }, [today])
  const dLabel = dDayLabel(today, home.openAt)
  const actions = homeActions(phase, group.id, home.myManitoBoxId)
  const canInvite = actions.some((a) => a.kind === 'invite')
  const solo = group.members.length <= 1
  const [notifyFallback, setNotifyFallback] = useState(home.notifyFallback)
  // The plaza mounts with boxes already loaded, so only boxes that arrive later drop in.
  const [plaza, setPlaza] = useState({ boxes: home.boxes, trees: home.trees })
  // Only the latest refresh is applied, so a slow older response cannot overwrite a newer one.
  const refreshSeq = useRef(0)
  usePlazaLive(group.id, () => {
    const seq = ++refreshSeq.current
    Promise.all([fetchGroupBoxes(group.id), loadTrees(group.id)]).then(
      // A failed tree read keeps the trees on screen instead of stripping every house.
      ([boxes, trees]) => {
        if (seq === refreshSeq.current) setPlaza((p) => ({ boxes, trees: trees ?? p.trees }))
      },
      (e) => console.error('plaza refresh failed', e),
    )
  })
  // A calendar event is no help once the boxes are open.
  const fallback = phase === 'opened' ? null : notifyFallback

  return (
    <main className="flex flex-col gap-4 px-4">
      <div className="flex flex-col items-center gap-2">
        <GroupSwitcher current={group.id} groups={home.myGroups} />
        <p className="chip">{[dLabel, `${formatKst(home.openAt)} 개봉`].filter(Boolean).join(' · ')}</p>
      </div>

      {fallback === 'banner' && <NotifyBanner openAt={home.openAt} me={me} onChange={setNotifyFallback} />}
      {phase !== 'opened' && fallback !== 'banner' && <CalendarButton openAt={home.openAt} />}

      {isUndelivered(home.draw, home.myManitoBoxId) && (
        <p role="status" className="rounded-lg bg-notice p-3 text-center text-sm">
          받을 사람이 없어 전달되지 않았어요
        </p>
      )}

      {solo ? (
        <section className="flex flex-col items-center gap-4 py-12 text-center">
          <span className={GROUP_MAP.house} aria-hidden>
            🏠
          </span>
          <p>
            {!canInvite
              ? '아무도 참여하지 않아 주고받은 선물이 없어요'
              : group.allManito
                ? '친구를 초대해야 내 마니또 선물이 전달돼요'
                : '아직 아무도 없어요. 친구를 초대해야 선물을 주고받을 수 있어요'}
          </p>
          {canInvite && (
            <button type="button" onClick={() => setSheet('invite')} className="w-full btn-primary">
              초대하기
            </button>
          )}
        </section>
      ) : (
        <GroupPlaza group={group} me={me} boxes={plaza.boxes} trees={plaza.trees} />
      )}

      <div className="sticky bottom-0 flex items-end gap-2 bg-surface py-4">
        <div className="flex flex-1 flex-col gap-2">
          {actions.map((a) =>
            a.kind === 'link' ? (
              <Link key={a.to} to={a.to} className="btn-primary">
                {a.label}
              </Link>
            ) : (
              // In the empty state the invite button sits in the message instead.
              !solo && (
                <button
                  key="invite"
                  type="button"
                  onClick={() => setSheet('invite')}
                  className="rounded-lg border py-3 font-semibold"
                >
                  초대하기
                </button>
              )
            ),
          )}
        </div>
        <button
          type="button"
          onClick={() => setSheet('members')}
          className="min-h-12 shrink-0 rounded-full border bg-surface px-4 text-sm font-semibold"
        >
          목록 보기
        </button>
      </div>

      {sheet === 'invite' && (
        <InviteSheet
          title="친구를 초대해요"
          code={group.inviteCode}
          groupName={group.name}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'members' && <MemberSheet group={group} me={me} onClose={() => setSheet(null)} />}
    </main>
  )
}

// Someone who joined a group and saved nothing never met the sheet's save-time question; this button is their way in.
function NotifyBanner({ openAt, me, onChange }: { openAt: Date; me: string; onChange(f: NotifyFallback): void }) {
  const openNotifySheet = useNotifySheet()
  async function pickChannel() {
    await openNotifySheet({ change: true })
    try {
      onChange(await fetchNotifyFallback(me))
    } catch (e) {
      console.error('notify fallback reload failed', e)
    }
  }
  return (
    <div role="status" className="flex flex-col gap-2 rounded-lg bg-notice p-3 text-center text-sm">
      <p className="break-keep">12/25 알림을 받을 곳이 없어요. 캘린더에 추가해 두세요</p>
      <CalendarButton openAt={openAt} />
      <button type="button" onClick={pickChannel} className="rounded-lg border bg-surface py-2 font-semibold">
        알림 받을 곳 정하기
      </button>
    </div>
  )
}

function GroupSwitcher({ current, groups }: { current: string; groups: GroupSummary[] }) {
  const navigate = useNavigate()
  return (
    <h1 className="relative text-xl font-bold">
      <select
        aria-label="내 그룹 전환"
        value={current}
        onChange={(e) => navigate(`/groups/${e.target.value}`)}
        className="max-w-full appearance-none bg-transparent pr-6 text-center"
      >
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 text-base">
        ▾
      </span>
    </h1>
  )
}

function MemberSheet({ group, me, onClose }: { group: Group; me: string; onClose(): void }) {
  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-label="멤버 목록"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-app rounded-t-2xl p-0 backdrop:bg-backdrop"
    >
      <div className="flex flex-col gap-2 px-4 pt-6 pb-8">
        <p className="text-center text-lg font-semibold">멤버</p>
        <ul className="flex flex-col">
          {group.members.map((m) => (
            <li key={m.userId}>
              <Link to={`/groups/${group.id}/members/${m.userId}`} className="flex min-h-12 items-center gap-3 py-2">
                <span className="size-10 shrink-0 overflow-hidden rounded-full bg-avatar">
                  <Avatar author={m} />
                </span>
                <span className="truncate">{m.nickname}</span>
                {m.userId === me && <span className="shrink-0 text-sm text-muted">내 집</span>}
              </Link>
            </li>
          ))}
        </ul>
        <form method="dialog">
          <button type="submit" className="w-full rounded-lg border py-2 text-sm">
            닫기
          </button>
        </form>
      </div>
    </dialog>
  )
}

export function HouseView({ house, me }: { house: House; me: string }) {
  const { group, owner } = house
  const phase = usePhase(house)
  const [tree, setTree] = useState(house.tree)
  const [decorating, setDecorating] = useState(false)
  const home = `/groups/${group.id}`

  if (!owner)
    return (
      <main className="flex flex-col items-center gap-4 px-4 py-16">
        <p>이 그룹에 없는 멤버예요</p>
        <Link to={home} className="rounded-lg border px-4 py-2">
          그룹 홈으로
        </Link>
      </main>
    )

  const mine = owner.userId === me
  const action = houseAction(phase, group.id, owner.userId, me, house.sentBoxId)
  return (
    <main className="flex flex-col items-center gap-4 px-4 pb-8">
      <Link to={home} className="self-start text-sm text-subtle">
        ‹ {group.name}
      </Link>
      <h1 className="text-xl font-bold">{mine ? '내 집' : `${owner.nickname}님의 집`}</h1>
      {/* Every box lies under the plaza tree, so a house shows only its owner's tree. */}
      {decorating && tree && phase !== 'opened' ? (
        <TreeDecorator
          groupId={group.id}
          initial={tree}
          onSaved={(saved) => {
            setTree(saved)
            setDecorating(false)
          }}
        />
      ) : (
        <span role="img" aria-label={mine ? '내 트리' : `${owner.nickname}님의 트리`}>
          <HouseTree decor={tree ?? EMPTY_TREE} size={200} />
        </span>
      )}
      {mine && phase === 'opened' && <p className="text-sm text-subtle">개봉 시각이 지나 트리를 더 꾸밀 수 없어요</p>}
      {!tree && <p className="text-sm text-subtle">트리를 불러오지 못했어요. 새로 고침해 주세요</p>}
      {mine && tree && phase !== 'opened' && !decorating && (
        <button type="button" onClick={() => setDecorating(true)} className="w-full btn-primary">
          트리 꾸미기
        </button>
      )}
      {!mine && phase !== 'opened' && <p className="text-sm text-subtle">보낸 사람·속은 {formatKst(house.openAt)}까지 잠겨 있어요</p>}
      {action && (
        <Link to={action.to} className="w-full btn-primary">
          {action.label}
        </Link>
      )}
    </main>
  )
}
