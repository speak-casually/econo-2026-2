import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { AppBarExtra, useAppBarTitle } from '../app/chrome'
import { useAuth } from '../auth/auth'
import { Art, Icon } from '../design/Svg'
import { toast } from '../design/toast'
import { Sheet } from '../design/ui'
import { fetchReceivedGifts, giftFaceUrl, type ReceivedGift } from '../features/gift/api'
import { giftHex } from '../features/gift/gift'
import { GiftBoxArt } from '../features/gift/GiftBoxArt'
import {
  fetchGroup,
  fetchGroupBoxes,
  fetchLeaderId,
  fetchMyGroups,
  fetchReceivedBoxes,
  fetchSentBoxes,
  findMyManitoBox,
  findMySentBox,
  forgetGroup,
  homeAction,
  houseAction,
  houseHref,
  openBoxHref,
  isUndelivered,
  lastGroupId,
  myGroupsKey,
  myGroupsTarget,
  rememberGroup,
  sentHouseIds,
  type BoxLook,
  type Group,
  type MyGroup,
  type Member,
  type Round,
} from '../features/group/home'
import { GROUP_MEMBER_MAX } from '../features/group/group'
import { OpenDateSheet } from '../features/group/OpenDateSheet'
import { InviteSheet } from '../features/group/InviteSheet'
import { matchNickname, SEARCH_FROM } from '../features/group/search'
import {
  clampSheetY,
  cycleSheetSnap,
  settleSheetSnap,
  sheetTranslateY,
  type VillageSheetHeights,
  type VillageSheetSnap,
} from '../features/group/sheet'
import { Loading, STOP_ACTION, StopView } from '../features/group/StopView'
import { ROOM, ROOM_PILE_MAX, room, roomLayout, SLEIGH_AREA, sleighFront, soloHouse, type RoomBox, type Villager } from '../features/group/village'
import { VillageMap } from '../features/group/VillageMap'
import { ContactBanner } from '../features/notify/ContactBanner'
import { fetchNotifyFallback, type NotifyFallback } from '../features/notify/notify'
import { fetchHouseCards, houseCardsKey, report, REPORT_REASONS, type CardPlace, type ReportReason, type ReportResult } from '../features/tree/api'
import { Avatar } from '../features/tree/Avatar'
import { todaysCard } from '../features/tree/card'
import { HouseCardList, HungCards, useHouseCards } from '../features/tree/HouseCards'
import { SAVE_FAILURE_MESSAGE } from '../features/tree/card'
import { cardHref, useLeaveCard, useVisit } from '../features/tree/cardPlace'
import { NOT_OPEN_MESSAGE, refusedBeforeOpen } from '../lib/errors'
import { correctScreens, keptScreens, useScreenData, warmScreen } from '../lib/screenData'
import { formatKstDay } from '../lib/kst'
import { supabase } from '../lib/supabase'
import { usePainted } from '../lib/usePainted'
import {
  dDayLabel,
  fetchAppConfig,
  formatKst,
  isBeforeOpen,
  msUntilNextKstDay,
  phaseAt,
  type Phase,
} from '../lib/time'
import { CardView } from './CardViewPage'

export type GroupHome = {
  group: Group
  // Who may set the open date.
  leader: Member | null
  myGroups: MyGroup[]
  myManitoBoxId: string | null
  // This round's box outsides by the member they sit in front of, and the members I put a designated box at.
  boxes: Record<string, BoxLook[]>
  sentTo: string[]
  // Before service_open_at a non-admin may look but not send gifts.
  notOpen: boolean
  notifyFallback: NotifyFallback
}

export type House = {
  group: Group
  // null when the user in the URL is not in this group.
  owner: Member | null
  boxes: BoxLook[]
  // The gifts I got in earlier rounds, only in my own house.
  past: ReceivedGift[]
  sentBoxId: string | null
  notOpen: boolean
}

// Both loaders return null when I am not a member of the group.
export async function loadGroupHome(groupId: string, me: string, isAdmin: boolean, shown: GroupHome | null = null): Promise<GroupHome | null> {
  const [config, { group, sent, boxes }, leaderId, myGroups, notifyFallback] = await Promise.all([
    fetchAppConfig(),
    loadRound(groupId, me),
    fetchLeaderId(groupId),
    fetchMyGroups(me),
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
    leader: group.members.find((m) => m.userId === leaderId) ?? null,
    myGroups,
    myManitoBoxId: findMyManitoBox(sent),
    boxes,
    sentTo: sentHouseIds(sent),
    notOpen: isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin),
    notifyFallback,
  }
}

// ponytail: the boxes wait for the group, one more trip to the server. Only it knows the round, and loading it may run
// the draw that gives the manito boxes their houses. Join them in one RPC if this load gets slow.
async function loadRound(groupId: string, me: string) {
  const group = await fetchGroup(groupId)
  const round = group?.round
  if (!round) return { group, sent: [], boxes: {} }
  const [sent, boxes] = await Promise.all([fetchSentBoxes(round.id, me), fetchGroupBoxes(round.id)])
  return { group, sent, boxes }
}

async function loadHouse(groupId: string, userId: string, me: string, isAdmin: boolean): Promise<House | null> {
  const [config, group] = await Promise.all([fetchAppConfig(), fetchGroup(groupId)])
  if (!group) return null
  const { round } = group
  const mine = userId === me
  const [gifts, boxes, sent] = await Promise.all([
    mine ? fetchReceivedGifts(groupId, me) : [],
    !mine && round ? fetchReceivedBoxes(round.id, userId) : [],
    !mine && round ? fetchSentBoxes(round.id, me) : [],
  ])
  return {
    group,
    owner: group.members.find((m) => m.userId === userId) ?? null,
    boxes: mine ? gifts.filter((g) => g.round.id === round?.id) : boxes,
    past: gifts.filter((g) => g.round.id !== round?.id),
    sentBoxId: findMySentBox(sent, userId),
    notOpen: isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin),
  }
}

// The leader set a date: the open group home shows it at once, and every kept screen loads again.
export function showOpenDate(groupId: string, round: Round): void {
  correctScreens((_, entry) => {
    const home = entry.data as Partial<GroupHome> | null
    if (home?.group?.id !== groupId || !('sentTo' in home)) return { ...entry, at: 0 }
    const started = home.group.round?.id !== round.id
    return { at: 0, data: { ...home, group: { ...home.group, round }, ...(started && { boxes: {}, sentTo: [], myManitoBoxId: null }) } }
  })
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
    <GroupLoader key={`${groupId}:${userId}`} keep={`house:${me}:${groupId}:${userId}`} load={() => {
      const place = { groupId, houseId: userId }
      void warmScreen(houseCardsKey(place), () => fetchHouseCards(place, me))
      return loadHouse(groupId, userId, me, isAdmin)
    }}>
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

// Re-renders when open_at passes, so a screen left open drops the gift buttons on time, and loads again: the first to do
// so runs the draw. Spread over 1-3s so a whole group looking on does not ask at once.
function usePhase(openAt: Date | null): Phase {
  const [now, setNow] = useState(() => new Date())
  const phase = phaseAt(openAt, now)
  // The open time that passed on this screen; a later round may pass on it too.
  const [passed, setPassed] = useState(0)
  useEffect(() => {
    if (!openAt || phase !== 'gifting') return
    // setTimeout overflows past ~24.8 days; waking early just schedules again.
    const wake = () => {
      setNow(new Date())
      if (Date.now() >= openAt.getTime()) setPassed(openAt.getTime())
    }
    const timer = setTimeout(wake, Math.max(0, Math.min(openAt.getTime() - Date.now(), 2 ** 31 - 1)))
    return () => clearTimeout(timer)
  }, [openAt, phase, now])
  useEffect(() => {
    if (!passed) return
    const timer = setTimeout(() => correctScreens((_, entry) => ({ ...entry, at: 0 })), 1000 + Math.random() * 2000)
    return () => clearTimeout(timer)
  }, [passed])
  return phase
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

type OpenSheet = 'invite' | 'members' | 'groups' | 'date' | null

const boxHex = (b: BoxLook) => ({ box: giftHex('box', b.boxColor), ribbon: giftHex('ribbon', b.ribbonColor) })
const SENT_LEGEND = '내가 선물을 놓은 집'
const CENTER_NOTE = { className: 'muted small', style: { textAlign: 'center', margin: 0 } } as const

// Groups whose village bitmap has already painted in this session skip the 2-rAF blank placeholder on revisit.
const paintedGroups = new Set<string>()
const DESKTOP_MEDIA = '(min-width: 960px) and (min-height: 600px)'
const DEFAULT_SHEET_HEIGHTS: VillageSheetHeights = { collapsed: 68, peek: 215, expanded: 360 }

function useMobileMap(): boolean {
  const [mobile, setMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? !window.matchMedia(DESKTOP_MEDIA).matches
      : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(DESKTOP_MEDIA)
    const onChange = () => setMobile(!mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return mobile
}

type SheetDrag = {
  id: number
  startY: number
  startTranslateY: number
  currentY: number
  lastY: number
  lastT: number
  velocity: number
  moved: boolean
  downOnly: boolean
}

// above is what the sheet stands under: at rest it takes the room left below it. Without one it takes a third.
function useBottomSheet(active: boolean, initial: VillageSheetSnap = 'peek') {
  const [snap, setSnap] = useState<VillageSheetSnap>(initial)
  const [heights, setHeights] = useState<VillageSheetHeights>(DEFAULT_SHEET_HEIGHTS)
  const rootRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<SheetDrag | null>(null)
  const draggedRef = useRef(false)
  const bodyTouchX = useRef(0)
  const clearDraggedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (active && snap !== 'expanded' && bodyRef.current) bodyRef.current.scrollTop = 0
  }, [active, snap])

  useEffect(
    () => () => {
      if (clearDraggedTimer.current !== null) clearTimeout(clearDraggedTimer.current)
    },
    [],
  )

  useLayoutEffect(() => {
    const sheetEl = sheetRef.current
    if (!active) {
      dragRef.current = null
      if (sheetEl) {
        sheetEl.classList.remove('dragging')
        sheetEl.style.transform = ''
      }
      return
    }
    const root = rootRef.current
    if (!root || !sheetEl) return
    const measure = () => {
      const rootH = root.clientHeight
      const collapsed = Math.max(56, Math.round(barRef.current?.offsetHeight || 68))
      const expanded = Math.max(collapsed, Math.round(sheetEl.offsetHeight))
      const targetPeek = Math.min(228, Math.max(collapsed + 44, Math.round(rootH * 0.32)))
      // A sheet one row of buttons taller than the peek opens whole, instead of cutting that row in half.
      const peek = expanded <= targetPeek + 60 ? expanded : Math.min(expanded, Math.max(collapsed, targetPeek))
      setHeights((prev) =>
        prev.collapsed === collapsed && prev.peek === peek && prev.expanded === expanded
          ? prev
          : { collapsed, peek, expanded },
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    ro.observe(sheetEl)
    if (barRef.current) ro.observe(barRef.current)
    return () => {
      ro.disconnect()
      dragRef.current = null
      sheetEl.classList.remove('dragging')
      sheetEl.style.transform = ''
    }
  }, [active])

  const startDrag = (id: number, clientY: number, timeStamp: number, downOnly: boolean) => {
    const startTranslateY = sheetTranslateY(snap, heights)
    dragRef.current = {
      id,
      startY: clientY,
      startTranslateY,
      currentY: startTranslateY,
      lastY: clientY,
      lastT: timeStamp,
      velocity: 0,
      moved: false,
      downOnly,
    }
  }

  const moveDrag = (id: number, clientY: number, timeStamp: number): boolean => {
    const d = dragRef.current
    const sheetEl = sheetRef.current
    if (!d || d.id !== id || !sheetEl) return false
    const dy = clientY - d.startY
    if (!d.moved) {
      if (d.downOnly && dy < -3) {
        dragRef.current = null
        return false
      }
      if (d.downOnly ? dy < 6 : Math.abs(dy) < 6) return false
      d.moved = true
      draggedRef.current = true
      sheetEl.classList.add('dragging')
    }
    const dt = timeStamp - d.lastT
    if (dt > 0) {
      const v = (clientY - d.lastY) / dt
      d.velocity = d.velocity * 0.3 + v * 0.7
      d.lastY = clientY
      d.lastT = timeStamp
    }
    const nextY = clampSheetY(d.startTranslateY + dy, heights)
    d.currentY = nextY
    sheetEl.style.transform = `translate3d(0, ${nextY}px, 0)`
    return true
  }

  const endDrag = (id: number, timeStamp: number, cancelled: boolean) => {
    const d = dragRef.current
    if (!d || d.id !== id) return
    dragRef.current = null
    const sheetEl = sheetRef.current
    if (!d.moved || !sheetEl) return
    sheetEl.classList.remove('dragging')
    const stale = timeStamp - d.lastT > 80
    const v = cancelled || stale ? 0 : d.velocity
    const next = settleSheetSnap(d.currentY, v, snap, heights)
    const targetY = sheetTranslateY(next, heights)
    sheetEl.style.setProperty('--sheet-y', `${targetY}px`)
    sheetEl.style.transform = ''
    setSnap(next)
    if (clearDraggedTimer.current !== null) clearTimeout(clearDraggedTimer.current)
    clearDraggedTimer.current = setTimeout(() => {
      draggedRef.current = false
      clearDraggedTimer.current = null
    }, 0)
  }

  const onBodyTouchStart = useEffectEvent((e: TouchEvent) => {
    const bodyEl = bodyRef.current
    if (!bodyEl || snap !== 'expanded' || e.touches.length !== 1) return
    // Something scrolled down, the body or a long letter in it, scrolls back up first.
    for (let el = e.target as Element | null; el; el = el === bodyEl ? null : el.parentElement) if (el.scrollTop > 0) return
    const t = e.touches[0]
    startDrag(t.identifier, t.clientY, e.timeStamp, true)
    bodyTouchX.current = t.clientX
  })
  const onBodyTouchMove = useEffectEvent((e: TouchEvent) => {
    const d = dragRef.current
    if (!d) return
    const t = Array.from(e.touches).find((x) => x.identifier === d.id)
    if (!t) return
    // Sideways is the card's own swipe.
    if (!d.moved && Math.abs(t.clientX - bodyTouchX.current) > Math.max(5, Math.abs(t.clientY - d.startY))) {
      dragRef.current = null
      return
    }
    if (moveDrag(t.identifier, t.clientY, e.timeStamp)) e.preventDefault()
  })
  const onBodyTouchEnd = useEffectEvent((e: TouchEvent) => {
    const d = dragRef.current
    if (!d) return
    const t = Array.from(e.changedTouches).find((x) => x.identifier === d.id)
    if (!t) return
    endDrag(t.identifier, e.timeStamp, e.type === 'touchcancel')
  })

  // Non-passive touchmove on scrollable expanded body so pulling down from scrollTop === 0 hands off to the sheet.
  useEffect(() => {
    if (!active) return
    const bodyEl = bodyRef.current
    if (!bodyEl) return
    bodyEl.addEventListener('touchstart', onBodyTouchStart, { passive: true })
    bodyEl.addEventListener('touchmove', onBodyTouchMove, { passive: false })
    bodyEl.addEventListener('touchend', onBodyTouchEnd, { passive: true })
    bodyEl.addEventListener('touchcancel', onBodyTouchEnd, { passive: true })
    return () => {
      bodyEl.removeEventListener('touchstart', onBodyTouchStart)
      bodyEl.removeEventListener('touchmove', onBodyTouchMove)
      bodyEl.removeEventListener('touchend', onBodyTouchEnd)
      bodyEl.removeEventListener('touchcancel', onBodyTouchEnd)
    }
  }, [active])

  const onWindowPointerMove = useEffectEvent((e: globalThis.PointerEvent) => {
    moveDrag(e.pointerId, e.clientY, e.timeStamp)
  })
  const onWindowPointerEnd = useEffectEvent((e: globalThis.PointerEvent) => {
    endDrag(e.pointerId, e.timeStamp, e.type === 'pointercancel')
  })

  useEffect(() => {
    if (!active) return
    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerEnd)
    window.addEventListener('pointercancel', onWindowPointerEnd)
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerEnd)
      window.removeEventListener('pointercancel', onWindowPointerEnd)
    }
  }, [active])

  const onBarPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!active || (e.pointerType === 'mouse' && e.button !== 0)) return
    if ((e.target as Element).closest('[data-sheet-action]')) return
    startDrag(e.pointerId, e.clientY, e.timeStamp, false)
  }

  const onBodyPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!active || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (snap === 'expanded') {
      if (e.pointerType === 'touch' || (bodyRef.current?.scrollTop ?? 0) > 0) return
      startDrag(e.pointerId, e.clientY, e.timeStamp, true)
      return
    }
    if (snap === 'peek') {
      startDrag(e.pointerId, e.clientY, e.timeStamp, false)
    }
  }

  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (draggedRef.current) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const toggleSnap = () => {
    if (draggedRef.current) return
    setSnap((cur) => cycleSheetSnap(cur))
  }

  return {
    snap,
    setSnap,
    heights,
    rootRef,
    sheetRef,
    barRef,
    bodyRef,
    sheetStyle: active ? ({ '--sheet-y': `${sheetTranslateY(snap, heights)}px` } as CSSProperties) : undefined,
    barHandlers: {
      onPointerDown: onBarPointerDown,
      onClickCapture,
    },
    bodyHandlers: {
      onPointerDown: onBodyPointerDown,
      onClickCapture,
    },
    toggleSnap,
  }
}

// For the operators' numbers. The server keeps only the first visit, so one call per page load is enough.
let homeVisitMarkedFor: string | null = null

function useMarkHomeVisit(me: string) {
  useEffect(() => {
    if (homeVisitMarkedFor === me) return
    homeVisitMarkedFor = me
    supabase.rpc('mark_home_visit').then(({ error }) => {
      if (!error) return
      homeVisitMarkedFor = null
      console.error('mark_home_visit failed', error)
    })
  }, [me])
}

export function GroupHomeView({ home, me }: { home: GroupHome; me: string }) {
  const { group, leader } = home
  const { round } = group
  const phase = usePhase(round?.openAt ?? null)
  const leads = leader?.userId === me && !home.notOpen
  const [sheet, setSheet] = useState<OpenSheet>(null)
  // Recomputed at KST midnight so D-n moves on while the page stays open, as the home chip does.
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(() => setToday(new Date()), msUntilNextKstDay(today))
    return () => clearTimeout(timer)
  }, [today])
  // The 그룹 tab comes back to this group.
  useEffect(() => rememberGroup(me, group.id), [me, group.id])
  useMarkHomeVisit(me)
  const dLabel = round && phase === 'gifting' ? dDayLabel(today, round.openAt) : null
  const dateLabel = !round ? '개봉일 미정' : `${formatKst(round.openAt)}${phase === 'opened' ? '에 열렸어요' : ' 개봉'}`
  // A full group turns people away, so it stops asking for them.
  const canInvite = group.members.length < GROUP_MEMBER_MAX
  const action = homeAction(phase, group.id, home.myManitoBoxId)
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
  const painted = usePainted()
  const drawVillage = painted || paintedGroups.has(group.id)
  useEffect(() => {
    if (!solo && drawVillage) paintedGroups.add(group.id)
  }, [solo, drawVillage, group.id])
  const isMobileMap = useMobileMap()
  const villageSheet = useBottomSheet(isMobileMap)
  const openInvite = useCallback(() => setSheet('invite'), [])
  const changeDate = leads && phase === 'gifting' && (
    <button type="button" data-sheet-action className="btn sm" aria-label="개봉일 바꾸기" onClick={() => setSheet('date')}>
      바꾸기
    </button>
  )

  const headerCol = (
    <div className="deskcol">
      <div className="row gh-desk-only" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="chip gold tnum">{[dLabel, dateLabel].filter(Boolean).join(' · ')}</span>
        {changeDate}
        {group.allManito && <span className="chip">마니또</span>}
      </div>
      <div className="gh-desk-only">
        {/* Eight letters and the arrow are what fits the desk column on one line at full size. */}
        <h2 className={`ghtitle hand${[...group.name].length > 8 ? ' long' : ''}`}>
          <button type="button" aria-haspopup="dialog" onClick={() => setSheet('groups')}>
            {group.name}
            <Icon name="chev" />
            <span className="sr">{home.myGroups.length > 1 ? '다른 그룹으로 이동' : '그룹 만들기'}</span>
          </button>
          <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
            <path d="M3 8 C 40 3, 70 11, 105 6 S 170 3, 197 7" filter="url(#crayon)" />
          </svg>
        </h2>
        <div className="small gh-sub">
          {home.myGroups.length > 1 ? '그룹 이름을 눌러 다른 그룹을 선택할 수 있어요' : '그룹 이름을 눌러 새 그룹을 만들 수 있어요'}
        </div>
        <div className="muted tnum" style={{ marginTop: 6 }}>
          멤버 {group.members.length}명{phase === 'gifting' && !solo && !home.notOpen && ' · 집을 눌러 선물 상자를 놓아 보세요'}
        </div>
      </div>

      {!solo && (
        <div className="gh-mobile-meta gh-mobile-only">
          <div className="legend">
            <span>
              <i style={{ background: 'var(--accent)' }} />
              {SENT_LEGEND}
            </span>
          </div>
          {phase === 'gifting' && !home.notOpen && <span className="muted small">집을 눌러 선물 놓기</span>}
        </div>
      )}

      {isUndelivered(round, home.myManitoBoxId) && (
        <div className="notice warn" role="status">
          <Icon name="info" />
          <span>받을 사람이 없어 전달되지 않았어요</span>
        </div>
      )}

      {fallback === 'banner' && <ContactBanner me={me} onChange={(fallback) => setPicked({ fallback })} />}
    </div>
  )

  const showInviteBtn = canInvite && !solo

  const actionsCol = (
    <div className="deskcol">
      {home.notOpen ? (
        <button type="button" disabled className="btn primary w-full">
          {NOT_OPEN_MESSAGE}
        </button>
      ) : (
        action && (
          <Link to={action.to} className="btn primary w-full">
            {action.label}
          </Link>
        )
      )}
      {leads && phase !== 'gifting' && (
        <button type="button" className={phase === 'none' ? 'btn primary w-full' : 'btn w-full'} onClick={() => setSheet('date')}>
          <Icon name="cal" />
          {phase === 'none' ? '개봉일 정하기' : '다음 개봉일 정하기'}
        </button>
      )}
      {!leads && phase === 'none' && !home.notOpen && (
        <p {...CENTER_NOTE}>{leader ? `${leader.nickname}님이 개봉일을 정하면` : '개봉일이 정해지면'} 선물을 보낼 수 있어요</p>
      )}
      <div className="gh-actions-row">
        {showInviteBtn && (
          <button key="invite" type="button" onClick={openInvite} className="btn w-full">
            초대하기
          </button>
        )}
        <div className="ghdock">
          <button type="button" onClick={() => setSheet('members')} className="btn w-full">
            <Icon name="list" />
            목록 보기
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <AppBarExtra>
        <Link className="iconbtn" to="/groups/new" aria-label="그룹 만들기">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
      </AppBarExtra>
      <div ref={villageSheet.rootRef} className="desk deskwide grouphome hasmap">
        <div className="pad stack gh">
          <div className="deskcol villagecol">
            {solo ? (
              <div className="vsolo">
                <div className="vsolo-house">
                  <Art html={soloHouse()} />
                </div>
                <div className="pen" style={{ fontSize: 22, lineHeight: 1.3 }}>
                  {group.allManito ? (
                    '친구를 초대해야 내 마니또 선물이 전달돼요'
                  ) : (
                    <>
                      아직 아무도 없어요.
                      <br />
                      친구를 초대해야 선물을 주고받을 수 있어요
                    </>
                  )}
                </div>
                <button type="button" onClick={openInvite} className="btn primary">
                  초대하기
                </button>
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
                  <VillageMap
                    name={group.name}
                    villagers={villagers}
                    onInvite={canInvite ? openInvite : null}
                    bottomInset={isMobileMap ? 200 : 0}
                  />
                ) : (
                  VILLAGE_SPACE
                )}
              </>
            )}
          </div>
          <div className="gh-hud">
            <button type="button" className="gh-pill" aria-haspopup="dialog" onClick={() => setSheet('groups')}>
              <span className="gh-pill-name">{group.name}</span>
              <Icon name="chev" />
              <span className="sr">{home.myGroups.length > 1 ? '다른 그룹으로 이동' : '그룹 만들기'}</span>
            </button>
            {dLabel && <span className="chip gold tnum gh-hud-chip">{dLabel}</span>}
            {group.allManito && <span className="chip gh-hud-chip">마니또</span>}
          </div>
          <div
            ref={villageSheet.sheetRef}
            className="gh-sheet"
            data-snap={villageSheet.snap}
            style={villageSheet.sheetStyle}
          >
            <div ref={villageSheet.barRef} className="gh-sheet-bar" {...villageSheet.barHandlers}>
              <button
                type="button"
                className="gh-sheet-handle"
                aria-label={villageSheet.snap === 'collapsed' ? '그룹 정보 펼치기' : '그룹 정보 접기'}
                aria-expanded={villageSheet.snap !== 'collapsed'}
                onClick={villageSheet.toggleSnap}
              >
                <span aria-hidden="true" />
              </button>
              <div className="gh-sheet-bar-row">
                <button type="button" className="gh-sheet-summary tnum" onClick={villageSheet.toggleSnap}>
                  멤버 {group.members.length}명 · {dateLabel}
                </button>
                {villageSheet.snap !== 'collapsed' && changeDate}
                {villageSheet.snap === 'collapsed' && (
                  <button
                    type="button"
                    data-sheet-action
                    className="btn sm"
                    onClick={() => setSheet('members')}
                  >
                    목록 보기
                  </button>
                )}
              </div>
            </div>
            <div ref={villageSheet.bodyRef} className="gh-sheet-body" {...villageSheet.bodyHandlers}>
              {headerCol}
              {actionsCol}
            </div>
          </div>
        </div>
      </div>

      {sheet === 'invite' && (
        <InviteSheet title="친구를 초대해요" code={group.inviteCode} groupName={group.name} onClose={() => setSheet(null)} />
      )}
      {sheet === 'groups' && <GroupSheet current={group.id} groups={home.myGroups} onClose={() => setSheet(null)} />}
      {sheet === 'date' && (
        <OpenDateSheet
          groupId={group.id}
          moving={phase === 'gifting' ? round : null}
          hasGifts={phase === 'opened' && Object.keys(home.boxes).length > 0}
          onSet={(next) => {
            showOpenDate(group.id, next)
            setSheet(null)
            toast('개봉일을 정했어요')
          }}
          onClose={() => setSheet(null)}
        />
      )}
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
function GroupSheet({ current, groups, onClose }: { current: string; groups: MyGroup[]; onClose(): void }) {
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
              멤버 {g.memberCount}명 · {g.openAt ? `${formatKst(g.openAt)} 개봉` : '개봉일 미정'}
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
  const { owner, group } = house
  if (!owner)
    return (
      <StopView icon="info" title="이 그룹에 없는 멤버예요">
        <Link to={`/groups/${group.id}`} {...STOP_ACTION}>
          그룹 홈으로
        </Link>
      </StopView>
    )
  return <HouseRoom house={house} owner={owner} me={me} />
}

// The card list as each visit left it, so coming back from a card finds the same place.
const leftCards = new Map<string, { snap: VillageSheetSnap; top: number }>()

function HouseRoom({ house, owner, me }: { house: House; owner: Member; me: string }) {
  const { group } = house
  const openAt = group.round?.openAt ?? null
  const phase = usePhase(openAt)
  const mine = owner.userId === me
  useAppBarTitle(mine ? '내 집' : `${owner.nickname}님의 집`)
  // By id: a reload may bring in a box ahead of it.
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = house.boxes.findIndex((b) => b.id === pickedId)
  const [sleighOpen, setSleighOpen] = useState(false)
  const [pastOpen, setPastOpen] = useState(false)
  const layout = roomLayout(house.boxes.length)
  const canOpen = mine && phase === 'opened'

  const cardId = useSearchParams()[0].get('card')
  const place = { groupId: group.id, houseId: owner.userId }
  const cards = useHouseCards(place, me)
  const houseCards = cards.state.status === 'ready' ? cards.state.data : null
  const hung = houseCards?.cards
  const action = houseAction(phase, group.id, owner.userId, me, house.sentBoxId)

  const visit = useVisit()
  const leaveCard = useLeaveCard()
  const closeCard = () => leaveCard(houseHref(group.id, owner.userId))
  const narrow = useMobileMap()
  const sheet = useBottomSheet(narrow, cardId ? 'expanded' : leftCards.get(visit)?.snap)
  const { snap, setSnap, bodyRef } = sheet
  const expanded = snap === 'expanded'
  const loaded = !!hung
  useLayoutEffect(() => {
    if (loaded && bodyRef.current) bodyRef.current.scrollTop = cardId ? 0 : (leftCards.get(visit)?.top ?? 0)
  }, [loaded, visit, cardId, bodyRef])
  // A card opens the sheet, and pulling the sheet down closes the card.
  useEffect(() => {
    if (cardId) setSnap('expanded')
  }, [cardId, setSnap])
  const onSnap = useEffectEvent(() => {
    leftCards.set(visit, { top: 0, ...leftCards.get(visit), snap })
    if (cardId && !expanded) closeCard()
  })
  useEffect(() => onSnap(), [snap])

  const boxNote =
    phase === 'none' && !mine ? '개봉일이 정해지면 선물을 놓을 수 있어요'
    : house.boxes.length === 0 ? '아직 놓인 선물이 없어요'
    : canOpen ? '상자를 눌러 선물을 열어 보세요'
    : null
  const actions = (
    <>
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
      {!mine && !house.notOpen && <CardButton place={place} todayId={todaysCard(houseCards?.mine ?? null, new Date())} loading={cards.state.status === 'loading'} />}
      {house.past.length > 0 && (
        <button type="button" className="btn w-full" onClick={() => setPastOpen(true)}>
          <Icon name="gift" />
          지난 선물
        </button>
      )}
    </>
  )
  const [reporting, setReporting] = useState(false)

  return (
    <div ref={sheet.rootRef} className="desk deskwide housepage">
      <AppBarExtra>
        <Link className="iconbtn" to={`/groups/${group.id}`} aria-label="그룹 마을로 가기">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12l5-4.5 5 4.5M3.5 11v8h7v-8M12.5 9.5L17 5.5l5 4.5M20.5 9v10h-7M6 19v-3.5h2V19M16 19v-4h2v4" />
          </svg>
        </Link>
      </AppBarExtra>
      {narrow && (
        <div className="gh-hud">
          {openAt && phase === 'gifting' && (
            <span className="chip gold tnum">
              <Icon name="lock" />
              {formatKst(openAt)}에 열려요
            </span>
          )}
          {boxNote && <span className="chip">{boxNote}</span>}
        </div>
      )}
      {narrow && !mine && (
        <button type="button" className="iconbtn roomflag" aria-label="프로필 신고" onClick={() => setReporting(true)}>
          <Icon name="flag" />
        </button>
      )}
      {reporting && (
        <Sheet aria-label={`${owner.nickname}님의 프로필 신고`} onClose={() => setReporting(false)}>
          <SheetClose />
          <h2 className="hand">{owner.nickname}님</h2>
          <ProfileReport userId={owner.userId} notOpen={house.notOpen} />
        </Sheet>
      )}
      {pastOpen && <PastSheet groupId={group.id} gifts={house.past} onClose={() => setPastOpen(false)} />}
      <div className="housebase" style={narrow ? { paddingBottom: sheet.heights.peek } : undefined}>
        <div className="room">
          <Art html={room(house.boxes.length)} aria-hidden />
          {hung && <HungCards cards={hung} />}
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
        <div className={`pad stack${cardId ? ' cardopen' : ''}`}>
          {!narrow && (
            <>
              {boxNote && (
                <p className="muted" style={{ margin: 0 }}>
                  {boxNote}
                </p>
              )}
              {openAt && phase === 'gifting' && (
                <div className="notice">
                  <Icon name="lock" />
                  <span>
                    선물 상자를 보낸 사람과 속은{' '}
                    <b className="tnum" style={{ color: 'var(--ink)' }}>
                      {formatKst(openAt)}
                    </b>
                    까지 잠겨 있어요
                  </span>
                </div>
              )}
              {actions}
            </>
          )}
          {/* On a phone it slides up over the room; beside the room on a desk it is a frame that scrolls (snow.css). */}
          <section ref={sheet.sheetRef} className="gh-sheet housecards" aria-labelledby="house-cards-title" data-snap={snap} style={sheet.sheetStyle}>
            <div ref={sheet.barRef} className="gh-sheet-bar" {...sheet.barHandlers} onClick={() => narrow && setSnap(expanded ? 'peek' : 'expanded')}>
              {narrow && (
                <button type="button" className="gh-sheet-handle" aria-label={expanded ? '카드 목록 내리기' : '카드 목록 올리기'} aria-expanded={expanded}>
                  <span aria-hidden="true" />
                </button>
              )}
              <div className="row between">
                <h2 id="house-cards-title" className="pen" style={{ fontSize: 26, margin: 0, fontWeight: 'inherit' }}>
                  {mine ? '내 트리에 걸린 카드' : `${owner.nickname}님의 트리에 걸린 카드`}
                </h2>
                {cardId ? (
                <button
                  type="button"
                  data-sheet-action
                  className="iconbtn"
                  aria-label="카드 닫기"
                  onClick={(e) => {
                    e.stopPropagation()
                    closeCard()
                  }}
                >
                  <Icon name="close" />
                </button>
              ) : (
                !!houseCards?.total && <span className="muted tnum">{houseCards.total}장</span>
              )}
              </div>
            </div>
            <div
              ref={bodyRef}
              className="gh-sheet-body"
              {...sheet.bodyHandlers}
              onScroll={(e) => !cardId && leftCards.set(visit, { snap, top: e.currentTarget.scrollTop })}
              // A mouse drag on a card pulls the sheet, not the card's link.
              onDragStart={(e) => e.preventDefault()}
              onFocus={(e) => narrow && e.target.matches(':focus-visible') && sheet.setSnap('expanded')}
            >
              {cardId && <CardView key={cardId} id={cardId} inHouse />}
              {/* Kept behind an open card: building the whole list again made closing it slow. */}
              <div hidden={cardId !== null} className="min-w-0">
                {narrow && (!mine || house.past.length > 0) && <div className="gh-actions-row houseactions">{actions}</div>}
                <HouseCardList load={cards} place={place} me={me} />
              </div>
            </div>
          </section>
          {!narrow && !mine && <ProfileReport userId={owner.userId} notOpen={house.notOpen} />}
        </div>
      </div>
    </div>
  )
}

// One card a day. When the cards fail to load, the editor finds the one I hung today, if any.
function CardButton({ place, todayId, loading }: { place: CardPlace; todayId: string | null; loading: boolean }) {
  const visit = useVisit()
  if (loading)
    return (
      <button type="button" disabled className="btn w-full">
        확인 중…
      </button>
    )
  return (
    <Link to={todayId ? cardHref(todayId, true) : `${houseHref(place.groupId, place.houseId)}/cards/new`} state={todayId ? { visit } : undefined} className="btn w-full">
      <Icon name="cards" />
      {todayId ? '오늘 건 카드' : '카드 걸기'}
    </Link>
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

// My gifts from earlier rounds, the newest first. Each leads to the open page, opened before or not.
function PastSheet({ groupId, gifts, onClose }: { groupId: string; gifts: ReceivedGift[]; onClose(): void }) {
  const rounds = new Map<string, ReceivedGift[]>()
  for (const g of gifts.toSorted((a, b) => b.round.openAt.getTime() - a.round.openAt.getTime()))
    rounds.set(g.round.id, [...(rounds.get(g.round.id) ?? []), g])
  return (
    <Sheet aria-labelledby="past-title" onClose={onClose}>
      <SheetClose />
      <h2 className="hand" id="past-title">
        지난 선물
      </h2>
      <div className="stack">
        {[...rounds.values()].map((round) => (
          <section key={round[0].round.id} aria-label={`${formatKstDay(round[0].round.openAt)}에 연 선물`}>
            <h3 className="muted small tnum" style={{ margin: '0 0 8px' }}>
              {formatKstDay(round[0].round.openAt)}
            </h3>
            <div className="sleighgrid">
              {round.map((b, i) => (
                <Link key={b.id} to={openBoxHref(groupId, b.id)} className={`roombox${b.openedAt ? ' opened' : ''}`} aria-label={`선물 상자 ${i + 1}${b.openedAt ? ', 열어 봄' : ''}`}>
                  <RoomBoxArt box={b} k={i} />
                </Link>
              ))}
            </div>
          </section>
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
