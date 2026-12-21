import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { AppBarExtra, useAppBarTitle } from '../app/chrome'
import { useAuth } from '../auth/auth'
import { Art, Icon } from '../design/Svg'
import { toast } from '../design/toast'
import { Sheet } from '../design/ui'
import { giftFaceUrl } from '../features/gift/api'
import { giftHex } from '../features/gift/gift'
import { GiftBoxArt } from '../features/gift/GiftBoxArt'
import {
  fetchDraw,
  fetchGroup,
  fetchGroupBoxes,
  fetchMyGroups,
  fetchReceivedBoxes,
  fetchSentBoxes,
  findMyManitoBox,
  findMySentBox,
  forgetGroup,
  homeActions,
  houseAction,
  openBoxHref,
  isUndelivered,
  lastGroupId,
  myGroupsKey,
  myGroupsTarget,
  rememberGroup,
  sentHouseIds,
  type BoxLook,
  type Draw,
  type Group,
  type MyGroup,
  type Member,
} from '../features/group/home'
import { GROUP_MEMBER_MAX } from '../features/group/group'
import { InviteSheet } from '../features/group/InviteSheet'
import { matchNickname, SEARCH_FROM } from '../features/group/search'
import { Loading, STOP_ACTION, StopView } from '../features/group/StopView'
import { ROOM, ROOM_PILE_MAX, room, roomLayout, SLEIGH_AREA, sleighFront, soloHouse, type RoomBox, type Villager } from '../features/group/village'
import { VillageMap } from '../features/group/VillageMap'
import { ContactBanner } from '../features/notify/ContactBanner'
import { fetchNotifyFallback, type NotifyFallback } from '../features/notify/notify'
import { report, REPORT_REASONS, type ReportReason, type ReportResult } from '../features/tree/api'
import { Avatar } from '../features/tree/Avatar'
import { SAVE_FAILURE_MESSAGE } from '../features/tree/card'
import { NOT_OPEN_MESSAGE, refusedBeforeOpen } from '../lib/errors'
import { keptScreens, useScreenData, warmScreen } from '../lib/screenData'
import { usePainted } from '../lib/usePainted'
import {
  dDayLabel,
  fetchAppConfig,
  formatKst,
  isBeforeOpen,
  msUntilNextKstDay,
  nextPhaseChange,
  phaseAt,
  type Phase,
  type PhaseTimes,
} from '../lib/time'

export type GroupHome = {
  group: Group
  myGroups: MyGroup[]
  myManitoBoxId: string | null
  // Box outsides by the member they sit in front of, and the members I put a designated box at.
  boxes: Record<string, BoxLook[]>
  sentTo: string[]
  draw: Draw | null
  // Before service_open_at a non-admin may look but not send gifts.
  notOpen: boolean
  deadlineAt: Date
  openAt: Date
  notifyFallback: NotifyFallback
}

export type House = {
  group: Group
  // null when the user in the URL is not in this group.
  owner: Member | null
  boxes: BoxLook[]
  sentBoxId: string | null
  notOpen: boolean
  deadlineAt: Date
  openAt: Date
}

// Both loaders return null when I am not a member of the group.
export async function loadGroupHome(groupId: string, me: string, isAdmin: boolean, shown: GroupHome | null = null): Promise<GroupHome | null> {
  const [config, group, myGroups, sent, boxes, draw, notifyFallback] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchMyGroups(me),
    fetchSentBoxes(me),
    fetchGroupBoxes(groupId),
    fetchDraw(groupId),
    // The banner is a hint, so failing to read the channel drops it, or keeps the one
    // on screen, and still loads the group.
    fetchNotifyFallback(me).catch((e): NotifyFallback => {
      console.error('notify fallback load failed', e)
      return shown?.notifyFallback ?? null
    }),
  ])
  if (!group) {
    forgetGroup(me, groupId)
    return null
  }
  return {
    group,
    myGroups,
    myManitoBoxId: findMyManitoBox(sent, groupId),
    boxes,
    sentTo: sentHouseIds(sent, groupId),
    draw,
    notOpen: isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin),
    deadlineAt: config.deadlineAt,
    openAt: config.openAt,
    notifyFallback,
  }
}

async function loadHouse(groupId: string, userId: string, me: string, isAdmin: boolean): Promise<House | null> {
  const [config, group, sent, boxes] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchSentBoxes(me),
    fetchReceivedBoxes(groupId, userId),
  ])
  if (!group) return null
  const owner = group.members.find((m) => m.userId === userId) ?? null
  return {
    group,
    owner,
    boxes,
    sentBoxId: findMySentBox(sent, groupId, userId),
    notOpen: isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin),
    deadlineAt: config.deadlineAt,
    openAt: config.openAt,
  }
}

// The 그룹 tab lands here when it knows of no last group, so the tap answers at once while my groups load. The tap may
// have come before the session was ready, so the last group is looked up again. Keyed by the visit: another tap retries.
export function GroupsPage() {
  const me = useAuth().profile?.id
  const { key } = useLocation()
  if (!me) return null
  const last = lastGroupId(me)
  if (last) return <Navigate to={`/groups/${last}`} replace />
  return (
    <GroupLoader key={key} keep={myGroupsKey(me)} load={() => fetchMyGroups(me)} loading={<GroupHomeFrame />}>
      {(groups) => <Navigate to={myGroupsTarget(groups)} replace />}
    </GroupLoader>
  )
}

const groupKey = (me: string, groupId: string) => `group:${me}:${groupId}`

// The screen the 그룹 tab opens: the last group, else the first of my groups, whose list the tab then reads to skip
// /groups. With no group the list alone is enough, as the tab goes to the form for a first group.
export async function warmGroupHome(me: string, isAdmin: boolean): Promise<GroupHome | null> {
  let id = lastGroupId(me)
  if (!id) {
    await warmScreen(myGroupsKey(me), () => fetchMyGroups(me))
    id = (keptScreens().get(myGroupsKey(me))?.data as MyGroup[] | undefined)?.[0]?.id ?? null
  }
  const group = id
  return group ? warmScreen(groupKey(me, group), () => loadGroupHome(group, me, isAdmin)) : null
}

export function GroupHomePage() {
  const { groupId = '' } = useParams()
  const { profile, session } = useAuth()
  const me = profile?.id
  if (!me) return null
  const isAdmin = session?.user.app_metadata.role === 'admin'
  return (
    <GroupLoader<GroupHome> key={groupId} keep={groupKey(me, groupId)} load={(shown) => loadGroupHome(groupId, me, isAdmin, shown)} loading={<GroupHomeFrame />}>
      {(home) => <GroupHomeView home={home} me={me} />}
    </GroupLoader>
  )
}

export function HousePage() {
  const { groupId = '', userId = '' } = useParams()
  const { profile, session } = useAuth()
  const me = profile?.id
  if (!me) return null
  const isAdmin = session?.user.app_metadata.role === 'admin'
  return (
    <GroupLoader key={`${groupId}:${userId}`} keep={`house:${me}:${groupId}:${userId}`} load={() => loadHouse(groupId, userId, me, isAdmin)}>
      {(house) => <HouseView house={house} me={me} />}
    </GroupLoader>
  )
}

// Callers key it by the URL params, so a new group or house starts from loading, or from what `keep` names. load
// returns null when I am not a member of the group.
export function GroupLoader<T>({
  keep = null,
  freshMs = 0,
  load,
  loading = <Loading>불러오는 중이에요</Loading>,
  children,
}: {
  keep?: string | null
  freshMs?: number
  load(shown: T | null): Promise<T | null>
  loading?: ReactNode
  children(data: T): ReactNode
}) {
  const { state, retry } = useScreenData(keep, load, null, freshMs)

  switch (state.status) {
    case 'loading':
      return loading
    case 'error':
      return (
        <StopView icon="info" title="그룹을 불러오지 못했어요">
          <button type="button" onClick={retry} {...STOP_ACTION}>
            다시 시도
          </button>
        </StopView>
      )
    case 'ready':
      return state.data !== null ? (
        children(state.data)
      ) : (
        <StopView title="이 그룹의 멤버가 아니에요" text="초대 링크로 들어온 멤버만 이 그룹을 볼 수 있어요">
          <Link to="/" {...STOP_ACTION}>
            홈으로
          </Link>
        </StopView>
      )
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

// The village's place on the screen before it is drawn: the same box, so nothing moves when the map comes.
const VILLAGE_SPACE = (
  <div className="vmapbox">
    <div className="vmap" />
  </div>
)

// The group home before its data, with the heights it will have on a phone so the map stays where it was.
function GroupHomeFrame() {
  return (
    <div className="desk deskwide grouphome" role="status" aria-label="그룹을 불러오는 중이에요">
      <div className="pad stack gh">
        <div className="deskcol">
          <div className="skel" style={{ height: 26, width: 141 }} />
          <div style={{ height: 96 }}>
            <div className="skel" style={{ height: 40, width: '60%' }} />
            <div className="skel" style={{ height: 14, width: '70%', marginTop: 12 }} />
            <div className="skel" style={{ height: 14, width: '80%', marginTop: 10 }} />
          </div>
        </div>
        <div className="deskcol villagecol">
          <div className="skel" style={{ height: 19, width: 115 }} />
          {VILLAGE_SPACE}
        </div>
      </div>
    </div>
  )
}

type OpenSheet = 'invite' | 'members' | 'groups' | null

const houseHref = (groupId: string, userId: string) => `/groups/${groupId}/members/${userId}`
const boxHex = (b: BoxLook) => ({ box: giftHex('box', b.boxColor), ribbon: giftHex('ribbon', b.ribbonColor) })
const SENT_LEGEND = '내가 선물을 놓은 집'
const CENTER_NOTE = { className: 'muted small', style: { textAlign: 'center', margin: 0 } } as const

export function GroupHomeView({ home, me }: { home: GroupHome; me: string }) {
  const { group } = home
  const phase = usePhase(home)
  const [sheet, setSheet] = useState<OpenSheet>(null)
  // Recomputed at KST midnight so D-n moves on while the page stays open, as the home chip does.
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setToday(new Date()), msUntilNextKstDay(today))
    return () => clearTimeout(timer)
  }, [today])
  // The 그룹 tab comes back to this group.
  useEffect(() => rememberGroup(me, group.id), [me, group.id])
  const dLabel = dDayLabel(today, home.openAt)
  // A full group turns people away, so it stops asking for them.
  const full = group.members.length >= GROUP_MEMBER_MAX
  const actions = homeActions(phase, group.id, home.myManitoBoxId).filter((a) => !(full && a.kind === 'invite'))
  const canInvite = actions.some((a) => a.kind === 'invite')
  const solo = group.members.length <= 1
  // Set once I register a contact here; until then the loaded value counts, which a reload may change.
  const [picked, setPicked] = useState<{ fallback: NotifyFallback } | null>(null)
  // The 12/25 notice is no help once the boxes are open.
  const fallback = phase === 'opened' ? null : picked ? picked.fallback : home.notifyFallback
  const villagers = useMemo(
    (): Villager[] =>
      group.members.map((m) => ({
        nickname: m.nickname,
        isMe: m.userId === me,
        sentByMe: home.sentTo.includes(m.userId),
        href: houseHref(group.id, m.userId),
        boxes: (home.boxes[m.userId] ?? []).map(boxHex),
      })),
    [group, home.boxes, home.sentTo, me],
  )
  // Drawing a village takes long enough to look frozen on a phone, so the rest of the screen comes first.
  const drawVillage = usePainted()

  return (
    <>
      <AppBarExtra>
        <Link className="iconbtn" to="/groups/new" aria-label="그룹 만들기">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
      </AppBarExtra>
      <div className="desk deskwide grouphome">
        <div className="pad stack gh">
          <div className="deskcol">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="chip gold tnum">{[dLabel, `${formatKst(home.openAt)} 개봉`].filter(Boolean).join(' · ')}</span>
              {group.allManito && <span className="chip">마니또</span>}
            </div>
            <div>
              <h2 className="ghtitle hand">
                <button type="button" aria-haspopup="dialog" onClick={() => setSheet('groups')}>
                  {group.name}
                  <Icon name="chev" />
                  <span className="sr">{home.myGroups.length > 1 ? '다른 그룹으로 이동' : '그룹 만들기'}</span>
                </button>
                <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M3 8 C 40 3, 70 11, 105 6 S 170 3, 197 7" filter="url(#crayon)" />
                </svg>
              </h2>
              <div className="small" style={{ marginTop: 6 }}>
                {home.myGroups.length > 1 ? '그룹 이름을 눌러 다른 그룹을 선택할 수 있어요' : '그룹 이름을 눌러 새 그룹을 만들 수 있어요'}
              </div>
              <div className="muted tnum" style={{ marginTop: 6 }}>
                멤버 {group.members.length}명{phase === 'gifting' && !solo && !home.notOpen && ' · 집을 눌러 선물 상자를 놓아 보세요'}
              </div>
            </div>

            {isUndelivered(home.draw, home.myManitoBoxId) && (
              <div className="notice warn" role="status">
                <Icon name="info" />
                <span>받을 사람이 없어 전달되지 않았어요</span>
              </div>
            )}

            {fallback === 'banner' && <ContactBanner me={me} onChange={(fallback) => setPicked({ fallback })} />}

          </div>
          <div className="deskcol villagecol">
            {solo ? (
              <div className="vsolo">
                <div className="vsolo-house">
                  <Art html={soloHouse()} />
                </div>
                <div className="pen" style={{ fontSize: 22, lineHeight: 1.3 }}>
                  {!canInvite ? (
                    '아무도 참여하지 않아 주고받은 선물이 없어요'
                  ) : group.allManito ? (
                    '친구를 초대해야 내 마니또 선물이 전달돼요'
                  ) : (
                    <>
                      아직 아무도 없어요.
                      <br />
                      친구를 초대해야 선물을 주고받을 수 있어요
                    </>
                  )}
                </div>
                {canInvite && (
                  <button type="button" onClick={() => setSheet('invite')} className="btn primary">
                    초대하기
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="legend">
                  <span>
                    <i style={{ background: 'var(--accent)' }} />
                    {SENT_LEGEND}
                  </span>
                </div>
                {drawVillage ? (
                  <VillageMap name={group.name} villagers={villagers} onInvite={canInvite ? () => setSheet('invite') : null} />
                ) : (
                  VILLAGE_SPACE
                )}
              </>
            )}

          </div>
          <div className="deskcol">
            {phase === 'waiting' && <p {...CENTER_NOTE}>선물 놓기가 마감됐어요 · {formatKst(home.openAt)}에 함께 열어요</p>}
            {actions.map((a) =>
              a.kind === 'link' ? (
                home.notOpen ? (
                  <button key={a.to} type="button" disabled className="btn primary w-full">
                    {NOT_OPEN_MESSAGE}
                  </button>
                ) : (
                  <Link key={a.to} to={a.to} className="btn primary w-full">
                    {a.label}
                  </Link>
                )
              ) : (
                // In the empty state the invite button sits in the message instead.
                !solo && (
                  <button key="invite" type="button" onClick={() => setSheet('invite')} className="btn w-full">
                    초대하기
                  </button>
                )
              ),
            )}
          </div>
        </div>
        {/* Always in reach: a house on a map that pans is hard to hit (FE-09). */}
        <div className="ghdock">
          <button type="button" onClick={() => setSheet('members')} className="btn w-full">
            <Icon name="list" />
            목록 보기
          </button>
        </div>
      </div>

      {sheet === 'invite' && (
        <InviteSheet title="친구를 초대해요" code={group.inviteCode} groupName={group.name} onClose={() => setSheet(null)} />
      )}
      {sheet === 'groups' && <GroupSheet current={group.id} groups={home.myGroups} openAt={home.openAt} onClose={() => setSheet(null)} />}
      {sheet === 'members' && <MemberSheet group={group} me={me} sentTo={home.sentTo} onClose={() => setSheet(null)} />}
    </>
  )
}

// Stays in the corner while a long list scrolls.
function SheetClose() {
  return (
    <form method="dialog" className="sheetclose">
      <button type="submit" aria-label="닫기" className="iconbtn">
        <Icon name="close" />
      </button>
    </form>
  )
}

// My groups, moved here from the my page: each with its member count, and the way to make another.
function GroupSheet({ current, groups, openAt, onClose }: { current: string; groups: MyGroup[]; openAt: Date; onClose(): void }) {
  return (
    <Sheet aria-label="내 그룹" onClose={onClose}>
      <SheetClose />
      <h2 className="hand">내 그룹</h2>
      <p className="muted small" style={{ margin: '-4px 0 6px' }}>
        이동할 그룹을 선택하거나 새 그룹을 만들어 보세요
      </p>
      {groups.map((g) => (
        <Link key={g.id} to={`/groups/${g.id}`} className="listrow" aria-current={g.id === current ? 'page' : undefined} onClick={onClose}>
          <span className="grow">
            {g.name}
            <br />
            <span className="muted small tnum">
              멤버 {g.memberCount}명 · {formatKst(openAt)} 개봉
            </span>
          </span>
          {g.id === current ? <span className="chip gold">지금 그룹</span> : <Icon name="right" />}
        </Link>
      ))}
      <Link to="/groups/new" className="listrow" style={{ color: 'var(--accent)' }} onClick={onClose}>
        <span style={{ width: 20, textAlign: 'center', flex: 'none' }}>+</span>
        <span className="grow">그룹 만들기</span>
      </Link>
    </Sheet>
  )
}

function MemberSheet({ group, me, sentTo, onClose }: { group: Group; me: string; sentTo: string[]; onClose(): void }) {
  const [query, setQuery] = useState('')
  const found = matchNickname(group.members, query, (m) => m.nickname)
  return (
    <Sheet aria-label="멤버 목록" onClose={onClose}>
      <SheetClose />
      <h2 className="hand">멤버 목록</h2>
      <div className="legend" style={{ margin: '-4px 0 6px' }}>
        <span>
          <i style={{ background: 'var(--accent)' }} />
          {SENT_LEGEND}
        </span>
      </div>
      {group.members.length >= SEARCH_FROM && (
        <input type="search" className="input" placeholder="닉네임으로 찾기" aria-label="멤버 찾기" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      {found.length === 0 && <p {...CENTER_NOTE}>그런 이름의 멤버가 없어요</p>}
      {found.map((m) => (
        <Link key={m.userId} to={houseHref(group.id, m.userId)} className="listrow">
          <div className="avatar" style={{ overflow: 'hidden' }}>
            <Avatar author={m} />
          </div>
          <span className="grow">
            {m.nickname}
            {m.userId === me && (
              <>
                {' '}
                <span className="chip gold" style={{ height: 20, padding: '0 6px' }}>
                  내 집
                </span>
              </>
            )}
          </span>
          {sentTo.includes(m.userId) && <i className="vdot" role="img" aria-label={SENT_LEGEND} />}
          <Icon name="right" />
        </Link>
      ))}
    </Sheet>
  )
}

export function HouseView({ house, me }: { house: House; me: string }) {
  const { group, owner } = house
  const phase = usePhase(house)
  const mine = owner?.userId === me
  useAppBarTitle(owner && (mine ? '내 집' : `${owner.nickname}님의 집`))
  // By id: a reload may bring in a box ahead of it.
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = house.boxes.findIndex((b) => b.id === pickedId)
  const [sleighOpen, setSleighOpen] = useState(false)
  const layout = roomLayout(house.boxes.length)
  const canOpen = mine && phase === 'opened'

  if (!owner)
    return (
      <StopView icon="info" title="이 그룹에 없는 멤버예요">
        <Link to={`/groups/${group.id}`} {...STOP_ACTION}>
          그룹 홈으로
        </Link>
      </StopView>
    )

  const action = houseAction(phase, group.id, owner.userId, me, house.sentBoxId)
  return (
    <div className="desk deskwide housepage">
      <div className="room">
        <Art html={room(house.boxes.length)} aria-hidden />
        {house.boxes.length > 0 && (
          // One picture for the whole pile, so a screen reader does not count the boxes either. Once the boxes are
          // open, each box in my own house is mine to open, so each is a button, and so is the sleigh.
          <div {...(canOpen ? { role: 'group', 'aria-label': '트리 아래 놓인 내 선물 상자들' } : { role: 'img', 'aria-label': '트리 아래 놓인 선물 상자들' })}>
            {layout.sleigh?.map((spot) => (
              <div key={house.boxes[spot.k].id} style={roomPlace(spot)}>
                <RoomBoxArt box={house.boxes[spot.k]} k={spot.k} />
              </div>
            ))}
            {layout.sleigh && <Art html={sleighFront()} className="roomlayer" aria-hidden />}
            {layout.sleigh && canOpen && (
              <button type="button" className="roomsleigh" style={roomArea(SLEIGH_AREA)} aria-label="썰매에 실린 선물 상자들" onClick={() => setSleighOpen(true)} />
            )}
            {layout.pile.map((spot) => {
              const b = house.boxes[spot.k]
              return canOpen ? (
                <button
                  key={b.id}
                  type="button"
                  className="roombox"
                  style={roomPlace(spot)}
                  aria-label={`선물 상자 ${spot.k + 1}${b.openedAt ? ', 열어 봄' : ''}`}
                  onClick={() => setPickedId(b.id)}
                >
                  <RoomBoxArt box={b} k={spot.k} />
                </button>
              ) : (
                <div key={b.id} style={roomPlace(spot)}>
                  <RoomBoxArt box={b} k={spot.k} />
                </div>
              )
            })}
          </div>
        )}
        {sleighOpen && (
          <SleighSheet
            boxes={house.boxes.slice(ROOM_PILE_MAX)}
            onPick={(id) => {
              setSleighOpen(false)
              setPickedId(id)
            }}
            onClose={() => setSleighOpen(false)}
          />
        )}
        {picked >= 0 && (
          <BoxSheet house={house} box={house.boxes[picked]} seed={picked + 9} onClose={() => setPickedId(null)} />
        )}
      </div>
      <div className="pad stack">
        <div className="pen" style={{ fontSize: 26 }}>
          {mine ? '내 트리 아래' : `${owner.nickname}님의 트리 아래`}
        </div>
        {canOpen && house.boxes.length > 0 && (
          <p className="muted" style={{ margin: 0 }}>
            상자를 눌러 선물을 열어 보세요
          </p>
        )}
        {house.boxes.length === 0 && (
          <p className="muted" style={{ margin: 0 }}>
            아직 놓인 선물이 없어요
          </p>
        )}
        {phase !== 'opened' && (
          <div className="notice">
            <Icon name="lock" />
            <span>
              보낸 사람·속은{' '}
              <b className="tnum" style={{ color: 'var(--ink)' }}>
                {formatKst(house.openAt)}
              </b>
              까지 잠겨 있어요
            </span>
          </div>
        )}
        {phase === 'waiting' && !mine && <p {...CENTER_NOTE}>선물 놓기가 마감됐어요</p>}
        {action &&
          (house.notOpen ? (
            <button type="button" disabled className="btn primary w-full">
              {NOT_OPEN_MESSAGE}
            </button>
          ) : (
            <Link to={action.to} className={house.sentBoxId ? 'btn w-full' : 'btn primary w-full'}>
              {action.label}
            </Link>
          ))}
        {!mine && <ProfileReport userId={owner.userId} notOpen={house.notOpen} />}
      </div>
    </div>
  )
}

// A box in my own house once the boxes are open: it leads straight to that box on the open page.
// A box as it stands in the room: its spot as a share of the picture, and its own tilt on top of the art's.
const roomPlace = ({ x, y, size, tilt }: RoomBox) =>
  ({ position: 'absolute', left: `${(x / ROOM.w) * 100}%`, top: `${(y / ROOM.h) * 100}%`, width: `${(size / ROOM.w) * 100}%`, rotate: `${tilt}deg` }) as const

const roomArea = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) =>
  ({ position: 'absolute', left: `${(x / ROOM.w) * 100}%`, top: `${(y / ROOM.h) * 100}%`, width: `${(w / ROOM.w) * 100}%`, height: `${(h / ROOM.h) * 100}%` }) as const

// Each box looks the way its sender decorated it. k, its place in the house's list, also seeds its tilt.
function RoomBoxArt({ box, k }: { box: BoxLook; k: number }) {
  return (
    <GiftBoxArt boxColor={box.boxColor} ribbonColor={box.ribbonColor} stickers={box.stickers} art={box.face ? giftFaceUrl(box.face) : ''} seed={k + 9} />
  )
}

// The boxes that did not fit under the tree, laid out to be picked one by one. Opened only in my own house once the
// boxes can be opened; like the room, it does not count them.
function SleighSheet({ boxes, onPick, onClose }: { boxes: BoxLook[]; onPick(id: string): void; onClose(): void }) {
  return (
    <Sheet aria-labelledby="sleigh-title" onClose={onClose}>
      <h2 className="hand" id="sleigh-title">
        썰매 속 선물
      </h2>
      <p className="muted" style={{ margin: '-6px 0 14px' }}>
        하나씩 눌러서 열어 보세요
      </p>
      <div className="sleighgrid">
        {boxes.map((b, i) => (
          <button
            key={b.id}
            type="button"
            className={`roombox${b.openedAt ? ' opened' : ''}`}
            aria-label={`선물 상자 ${ROOM_PILE_MAX + i + 1}${b.openedAt ? ', 열어 봄' : ''}`}
            onClick={() => onPick(b.id)}
          >
            <RoomBoxArt box={b} k={ROOM_PILE_MAX + i} />
          </button>
        ))}
      </div>
    </Sheet>
  )
}

function BoxSheet({ house, box, seed, onClose }: { house: House; box: BoxLook; seed: number; onClose(): void }) {
  return (
    <Sheet aria-label="선물 상자" onClose={onClose}>
      <div className="boxsheet">
        <GiftBoxArt boxColor={box.boxColor} ribbonColor={box.ribbonColor} stickers={box.stickers} art={box.face ? giftFaceUrl(box.face) : ''} seed={seed} />
      </div>
      <h2 className="hand" style={{ textAlign: 'center', margin: 0 }}>
        {box.openedAt ? '열어 본 선물이에요' : '나에게 온 선물이에요'}
      </h2>
      <div className="stack" style={{ marginTop: 20 }}>
        <Link to={openBoxHref(house.group.id, box.id)} className="btn primary block">
          {box.openedAt ? '다시 보기' : '선물 열기'}
        </Link>
        <button type="button" className="btn block" onClick={onClose}>
          닫기
        </button>
      </div>
    </Sheet>
  )
}

const REPORT_NOTICE: Record<ReportResult, string> = {
  ok: '신고했어요',
  already: '이미 신고했어요',
  rate_limited: '잠시 후 다시 시도해 주세요',
  missing: '프로필을 찾을 수 없어요',
}

// The reasons open under the button and a tap sends at once, as on the card view.
function ProfileReport({ userId, notOpen }: { userId: string; notOpen: boolean }) {
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)

  async function send(reason: ReportReason) {
    setPicking(false)
    setBusy(true)
    try {
      toast(REPORT_NOTICE[await report('profile', userId, reason)])
    } catch (e) {
      console.error('report failed', e)
      toast(refusedBeforeOpen(e, notOpen) ? NOT_OPEN_MESSAGE : SAVE_FAILURE_MESSAGE.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setPicking(true)}
        disabled={notOpen || busy || picking}
        className="btn w-full"
        style={{ background: 'transparent', borderColor: 'transparent', color: 'var(--muted)' }}
      >
        <Icon name="flag" />
        프로필 신고
      </button>
      {picking && (
        <div className="reasons" role="group" aria-label="신고 사유">
          {REPORT_REASONS.map(({ id, label }) => (
            <button key={id} type="button" onClick={() => send(id)} className="btn sm">
              {label}
            </button>
          ))}
          <button type="button" onClick={() => setPicking(false)} className="btn sm" style={{ background: 'transparent' }}>
            취소
          </button>
        </div>
      )}
    </>
  )
}
