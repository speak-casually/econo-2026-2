import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { OCCASION } from '../lib/occasion'
import { useAppBarTitle } from '../app/chrome'
import { useAuth } from '../auth/auth'
import { forest, gift } from '../design/art'
import { Art, Icon, Snow } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal, Sheet } from '../design/ui'
import {
  cachedGiftPhotos,
  cachedOpenedGift,
  cachedReply,
  cachedYoutubeMeta,
  fetchReceivedGifts,
  fetchReply,
  giftFaceUrl,
  lookupYoutube,
  openGift,
  reportGift,
  sendReply,
  signGiftPhotos,
  warmOpenedGift,
  type ReceivedGift,
} from '../features/gift/api'
import type { GiftMusic } from '../features/gift/gift'
import { GiftBoxArt } from '../features/gift/GiftBoxArt'
import {
  boxButtonName,
  buildOpenGroups,
  countdownParts,
  GIFT_CONTENT_LABEL,
  giftContentTabs,
  openFailure,
  openFailureMessage,
  openTitle,
  REPLY_MAX,
  REPORT_MESSAGE,
  replyFailureMessage,
  reportSettled,
  startingBox,
  stepGiftTab,
  validateReply,
  type GiftContentTab,
  type OpenedGift,
  type OpenFailure,
  type OpenGroup,
  type ReportOutcome,
} from '../features/gift/open'
import { preloadYoutubeApi, YoutubePlayer } from '../features/gift/YoutubePlayer'
import { fetchDraws, fetchMyGroups, fetchSentBoxes, findMyManitoBox, isUndelivered } from '../features/group/home'
import { REPORT_REASONS, type ReportReason } from '../features/tree/api'
import { useCountdown, type Countdown } from '../lib/countdown'
import { correctScreens, keptScreens, warmScreen } from '../lib/screenData'
import { countChars } from '../lib/text'
import { fetchAppConfig, formatKst, peekAppConfig, reactionsClosed } from '../lib/time'
import { GroupLoader } from './GroupHomePage'

export type OpenData = {
  groups: OpenGroup<ReceivedGift>[]
  openAt: Date
  hasSent: boolean
}

export async function loadOpen(groupId: string | undefined, me: string): Promise<OpenData | null> {
  const [config, myGroups, boxes, sent, draws] = await Promise.all([
    fetchAppConfig(),
    fetchMyGroups(me),
    fetchReceivedGifts(me),
    fetchSentBoxes(me),
    fetchDraws(),
  ])
  if (groupId && !myGroups.some((g) => g.id === groupId)) return null
  const undeliveredGroupIds = new Set(
    myGroups
      .filter((g) => isUndelivered(draws[g.id] ?? null, findMyManitoBox(sent, g.id)))
      .map((g) => g.id),
  )
  return {
    groups: buildOpenGroups(myGroups, boxes, undeliveredGroupIds, groupId),
    openAt: config.openAt,
    hasSent: sent.some((b) => Boolean(b.recipientId)),
  }
}

const OPEN_FRESH_MS = 5 * 60 * 1000
const PREFETCH_BOXES = 3

const openKey = (me: string, groupId?: string) => `open:${me}:${groupId ?? 'all'}`

export const warmOpen = (me: string) => warmScreen(openKey(me), () => loadOpen(undefined, me))

function markOpenedInKept(boxId: string, openedAt: string): void {
  correctScreens((key, entry) => {
    if (key.startsWith('open:')) {
      const data = entry.data as OpenData | undefined
      if (!data?.groups) return entry
      let changed = false
      const groups = data.groups.map((g) => {
        if (!g.boxes.some((b) => b.id === boxId && !b.openedAt)) return g
        changed = true
        return { ...g, boxes: g.boxes.map((b) => (b.id === boxId && !b.openedAt ? { ...b, openedAt } : b)) }
      })
      return changed ? { ...entry, data: { ...data, groups } } : entry
    }
    if (key.startsWith('house:')) return { ...entry, at: 0 }
    return entry
  })
}

export function OpenPage() {
  const { groupId } = useParams()
  const me = useAuth().profile?.id
  const [round, setRound] = useState(0)
  const [freshMs] = useState(() => {
    const config = peekAppConfig()
    return config && Date.now() >= config.openAt.getTime() ? OPEN_FRESH_MS : 0
  })
  if (!me) return null
  const key = openKey(me, groupId)
  return (
    <GroupLoader key={`${key}:${round}`} keep={key} freshMs={freshMs} load={() => loadOpen(groupId, me)}>
      {(data) => (
        <OpenView
          data={data}
          onUnlock={() => {
            keptScreens().delete(key)
            setRound((n) => n + 1)
          }}
        />
      )}
    </GroupLoader>
  )
}

// The snowy forest strip above the countdown and above the empty state. ponytail: the login and home screens
// draw the same strip in their own files; one shared component belongs in design/ once those land.
function SceneHeader({ height, children }: { height: number; children: ReactNode }) {
  const rows: [pal: 'far' | 'mid' | 'near', count: number, size: number][] = [
    ['far', 10, Math.min(110, height * 0.3)],
    ['mid', 7, Math.min(140, height * 0.38)],
    ['near', 3, Math.min(170, height * 0.46)],
  ]
  return (
    <section className="treehero" style={{ height }}>
      <Snow density={1.1} />
      <svg
        className="treesvg"
        viewBox={`0 0 390 ${height}`}
        preserveAspectRatio="xMidYMax slice"
        style={{ position: 'absolute', inset: 0, height: '100%' }}
        aria-hidden="true"
      >
        <Art html={forest({ seed: 88, W: 390, G: height - 30, rows })} />
      </svg>
      <div
        className="herotext absolute inset-x-0 text-center"
        style={{ top: Math.round(height * 0.12), zIndex: 3, textShadow: '0 2px 14px rgb(var(--halo) / .9)' }}
      >
        {children}
      </div>
    </section>
  )
}

const Undelivered = ({ groupName }: { groupName?: string }) => (
  <div role="status" className="notice">
    <Icon name="info" />
    <span>{groupName ? `${groupName}에 보낸` : '내'} 마니또 선물은 받을 친구가 없어 전달되지 않았어요</span>
  </div>
)

export function OpenView({ data, onUnlock }: { data: OpenData; onUnlock?(): void }) {
  const left = useCountdown(data.openAt)
  const [lockedAtLoad] = useState(!left.done)
  const unlocked = lockedAtLoad && left.done
  // Spread over 0-2s so every open page does not refetch in the same second.
  useEffect(() => {
    if (!unlocked || !onUnlock) return
    const id = setTimeout(onUnlock, Math.random() * 2000)
    return () => clearTimeout(id)
  }, [unlocked, onUnlock])
  useAppBarTitle(left.done ? 'Eveday' : null)
  const allBoxes = data.groups.flatMap((g) => g.boxes)
  if (!left.done) return <Locked left={left} data={data} />
  if (allBoxes.length === 0) return <NothingReceived data={data} />
  const single = data.groups.length === 1 ? data.groups[0] : null
  return (
    <div className="pad stack deskwide openpage">
      <h2 className="hand" style={{ fontSize: 26, textAlign: 'center', color: 'var(--accent)', margin: 0 }}>
        {single ? `${single.name} · 받은 선물` : '받은 선물'}
      </h2>
      {single?.undelivered && <Undelivered />}
      <ReceivedBoxes groups={data.groups} openAt={data.openAt} />
    </div>
  )
}

// The row's first boxes are drawn larger, as if nearer.
const ROW_SIZES = [92, 74, 66]
const rowSize = (i: number) => ROW_SIZES[Math.min(i, ROW_SIZES.length - 1)]

const boxArt = (b: ReceivedGift, i: number, groupIndex = 0) => (
  <GiftBoxArt
    boxColor={b.boxColor}
    ribbonColor={b.ribbonColor}
    stickers={b.stickers}
    art={b.face ? giftFaceUrl(b.face) : ''}
    size={rowSize(i)}
    seed={groupIndex * 31 + i + 20}
  />
)

function Locked({ left, data }: { left: Countdown; data: OpenData }) {
  const parts = countdownParts(left)
  const multiple = data.groups.length > 1
  const allBoxes = data.groups.flatMap((g) => g.boxes)
  const undeliveredGroups = data.groups.filter((g) => g.undelivered)
  return (
    <div className="desk deskstand">
      <SceneHeader height={230}>
        <h2 className="hand" style={{ fontSize: 34, color: 'var(--snow)', margin: 0, lineHeight: 1.5 }}>
          조금만 기다려요
        </h2>
        <div className="pen tnum" style={{ fontSize: 24, color: 'var(--accent)' }}>
          {formatKst(data.openAt)}에 열 수 있어요
        </div>
      </SceneHeader>
      <div className="pad stack">
        {(!multiple || allBoxes.length === 0) &&
          undeliveredGroups.map((g) => <Undelivered key={g.id} groupName={multiple ? g.name : undefined} />)}
        <div className="panel">
          <h3 style={{ textAlign: 'center' }}>남은 시간</h3>
          <div className="countdown" role="timer" aria-label={`개봉까지 ${parts.map(([v, unit]) => `${Number(v)}${unit}`).join(' ')}`}>
            {parts.map(([value, unit]) => (
              <div key={unit}>
                <b>{value}</b>
                <span>{unit}</span>
              </div>
            ))}
          </div>
        </div>
        {allBoxes.length === 0 ? (
          <p className="muted" style={{ textAlign: 'center', margin: 0 }}>
            아직 도착한 선물이 없어요
          </p>
        ) : multiple ? (
          data.groups.map((g, gi) => (
            <section key={g.id} className="panel opengroup" aria-label={g.name}>
              <h3 className="hand opengroup-title">{g.name}</h3>
              {g.undelivered && <Undelivered />}
              {g.boxes.length > 0 ? (
                <div className="giftrow flex-wrap" role="img" aria-label="잠긴 선물">
                  {g.boxes.map((b, i) => (
                    <div key={b.id} className="giftbtn shrink-0">
                      {boxArt(b, i, gi)}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
                  아직 도착한 선물이 없어요
                </p>
              )}
            </section>
          ))
        ) : (
          <div className="giftrow flex-wrap" role="img" aria-label="잠긴 선물">
            {allBoxes.map((b, i) => (
              <div key={b.id} className="giftbtn shrink-0">
                {boxArt(b, i)}
              </div>
            ))}
          </div>
        )}
        <div className="notice">
          <Icon name="lock" />
          <span>개봉 전에는 상자를 열 수 없어요</span>
        </div>
      </div>
    </div>
  )
}

// Opening day's saddest screen, so it points somewhere instead of ending on "nothing".
function NothingReceived({ data }: { data: OpenData }) {
  const { groups, hasSent } = data
  const multiple = groups.length > 1
  const singleName = groups.length === 1 ? groups[0].name : null
  return (
    <div className="desk deskstand">
      <SceneHeader height={230}>
        <h2 className="hand" style={{ fontSize: 30, color: 'var(--snow)', margin: 0, lineHeight: 1.5 }}>
          {OCCASION.greeting}
        </h2>
        {singleName && (
          <div className="pen" style={{ fontSize: 22, color: 'var(--accent)' }}>
            {singleName}
          </div>
        )}
      </SceneHeader>
      <div className="pad stack" style={{ textAlign: 'center' }}>
        {groups
          .filter((g) => g.undelivered)
          .map((g) => (
            <Undelivered key={g.id} groupName={multiple ? g.name : undefined} />
          ))}
        <div className="grid place-items-center opacity-55">
          <Art html={GREY_BOX} />
        </div>
        <div className="hand" style={{ fontSize: 24, lineHeight: 1.35 }}>
          이번엔 도착한 선물이 없어요.
          {hasSent && (
            <>
              <br />
              내가 보낸 선물은 친구들이 열어 보고 있어요
            </>
          )}
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {hasSent && OCCASION.sentAnyway}
          공개 트리에 걸린 마음들도 둘러보세요.
        </p>
        {hasSent && (
          <Link to="/me" className="btn w-full">
            내가 보낸 선물 보기
          </Link>
        )}
        <Link to="/" className="btn primary w-full">
          공개 트리 보러 가기
        </Link>
      </div>
    </div>
  )
}

const GREY_BOX = gift('#3a4a66', '#8fa6c2', 84, 5)

// What the picked box shows under the row. idle: a box not opened yet waits for 상자 열기.
type Opening =
  | { status: 'idle' }
  | { status: 'opening'; boxId: string }
  | { status: 'failed'; failure: OpenFailure }
  | { status: 'opened'; gift: OpenedGift }

function ReceivedBoxes({ groups, openAt }: { groups: OpenGroup<ReceivedGift>[]; openAt: Date }) {
  const [params] = useSearchParams()
  const wanted = params.get('box')
  const allBoxes = groups.flatMap((g) => g.boxes)
  const wide = useWide()
  const [start] = useState(() => startingBox(allBoxes, wanted))
  const [wantedMatched] = useState(() => Boolean(wanted && allBoxes.some((b) => b.id === wanted)))
  const initialOpen = start.open && (wide || wantedMatched)
  const [openedAt, setOpenedAt] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState(start.id)
  const [sheetOpen, setSheetOpen] = useState(() => wantedMatched)
  const [opening, setOpening] = useState<Opening>(() => {
    if (!initialOpen) return { status: 'idle' }
    const hit = cachedOpenedGift(start.id)
    return hit ? { status: 'opened', gift: hit } : { status: 'opening', boxId: start.id }
  })
  const [senders, setSenders] = useState<Record<string, string>>(() => {
    const known: Record<string, string> = {}
    for (const b of allBoxes) {
      const hit = cachedOpenedGift(b.id)
      if (hit) known[b.id] = hit.sender.nickname
    }
    return known
  })
  const [tabByBox, setTabByBox] = useState<Record<string, GiftContentTab>>({})
  const row = useRef<HTMLDivElement>(null)
  const prevWide = useRef(wide)
  const lastWanted = useRef(wanted)

  const isOpened = (box: ReceivedGift) => Boolean(box.openedAt || openedAt[box.id])

  function load(boxId: string) {
    // Only the last box asked for may fill the card; an earlier answer arriving late is dropped.
    const settle = (next: Opening) => setOpening((cur) => (cur.status === 'opening' && cur.boxId === boxId ? next : cur))
    return openGift(boxId).then(
      (gift) => {
        setOpenedAt((cur) => (cur[boxId] ? cur : { ...cur, [boxId]: gift.openedAt }))
        setSenders((s) => (s[boxId] === gift.sender.nickname ? s : { ...s, [boxId]: gift.sender.nickname }))
        markOpenedInKept(boxId, gift.openedAt)
        settle({ status: 'opened', gift })
      },
      (e: unknown) => {
        console.error('open_gift failed', e)
        settle({ status: 'failed', failure: openFailure(e) })
      },
    )
  }

  function open(boxId: string) {
    const hit = cachedOpenedGift(boxId)
    if (hit) {
      setOpenedAt((cur) => (cur[boxId] ? cur : { ...cur, [boxId]: hit.openedAt }))
      setSenders((s) => (s[boxId] === hit.sender.nickname ? s : { ...s, [boxId]: hit.sender.nickname }))
      setOpening({ status: 'opened', gift: hit })
      return
    }
    setOpening({ status: 'opening', boxId })
    void load(boxId)
  }

  function pick(box: ReceivedGift) {
    if (opening.status === 'opening' && opening.boxId === box.id) {
      if (!wide) setSheetOpen(true)
      return
    }
    if (opening.status === 'opened' && opening.gift.boxId === box.id) {
      setPicked(box.id)
      if (!wide) setSheetOpen(true)
      return
    }
    setPicked(box.id)
    if (!wide) setSheetOpen(true)
    if (isOpened(box)) open(box.id)
    else setOpening({ status: 'idle' })
  }

  const loadFirst = useEffectEvent(() => {
    if (initialOpen && !cachedOpenedGift(start.id)) void load(start.id)
  })
  useEffect(() => loadFirst(), [])

  const syncWanted = useEffectEvent((nextWanted: string | null) => {
    if (!nextWanted || !allBoxes.some((b) => b.id === nextWanted)) return
    setPicked(nextWanted)
    if (!wide) setSheetOpen(true)
    open(nextWanted)
  })
  useEffect(() => {
    if (wanted === lastWanted.current) return
    lastWanted.current = wanted
    syncWanted(wanted)
  }, [wanted])

  const multiple = groups.length > 1
  const openedGroupName =
    multiple && opening.status === 'opened'
      ? groups.find((g) => g.boxes.some((b) => b.id === opening.gift.boxId))?.name
      : undefined

  const pickedEntry = (() => {
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi]
      const bi = g.boxes.findIndex((b) => b.id === picked)
      if (bi >= 0) return { group: g, groupIndex: gi, box: g.boxes[bi], boxIndex: bi }
    }
    return { group: groups[0], groupIndex: 0, box: allBoxes[0], boxIndex: 0 }
  })()

  const syncWide = useEffectEvent((nowWide: boolean) => {
    if (nowWide) {
      setSheetOpen(false)
      if (opening.status === 'idle' && isOpened(pickedEntry.box)) open(picked)
    } else if (opening.status === 'opened' || opening.status === 'opening') {
      setSheetOpen(true)
    }
  })
  useEffect(() => {
    if (wide === prevWide.current) return
    prevWide.current = wide
    syncWide(wide)
  }, [wide])

  const prefetchOpened = useEffectEvent(() => {
    const targets = allBoxes.filter((b) => b.openedAt && b.id !== start.id).slice(0, PREFETCH_BOXES)
    for (const b of targets) warmOpenedGift(b.id, preloadYoutubeApi)
  })
  useEffect(() => {
    const id = window.setTimeout(prefetchOpened, 150)
    return () => clearTimeout(id)
  }, [])

  const renderBox = (b: ReceivedGift, i: number, groupIndex: number) => {
    const opened = isOpened(b)
    const { shown, rest } = boxButtonName(b.kind, senders[b.id], i + 1, opened)
    const warm = () => {
      if (opened) warmOpenedGift(b.id, preloadYoutubeApi)
    }
    return (
      <button
        key={b.id}
        type="button"
        className={`giftbtn shrink-0 [&_svg]:overflow-visible ${opened ? 'opened' : ''}`}
        aria-pressed={wide || sheetOpen ? picked === b.id : false}
        onPointerEnter={warm}
        onFocus={warm}
        onClick={() => pick(b)}
      >
        {boxArt(b, i, groupIndex)}
        <span>{shown}</span>
        <span className="sr-only">{rest}</span>
      </button>
    )
  }

  const stage =
    opening.status === 'opened' ? (
      <GiftContents
        key={opening.gift.boxId}
        gift={opening.gift}
        groupName={openedGroupName}
        initialTab={tabByBox[opening.gift.boxId]}
        onTabChange={(next) =>
          setTabByBox((cur) => (cur[opening.gift.boxId] === next ? cur : { ...cur, [opening.gift.boxId]: next }))
        }
      />
    ) : (
      <div className="panel giftpreview">
        {multiple && <div className="muted small">{pickedEntry.group.name}</div>}
        <h3 className="hand" style={{ fontSize: 26, color: 'var(--accent)', margin: 0 }}>
          {pickedEntry.box.kind === 'manito' ? '마니또 선물' : '도착한 선물'}
        </h3>
        <div className="giftpreview-art">
          <GiftBoxArt
            boxColor={pickedEntry.box.boxColor}
            ribbonColor={pickedEntry.box.ribbonColor}
            stickers={pickedEntry.box.stickers}
            art={pickedEntry.box.face ? giftFaceUrl(pickedEntry.box.face) : ''}
            size={144}
            seed={pickedEntry.groupIndex * 31 + pickedEntry.boxIndex + 20}
          />
        </div>
        {opening.status === 'idle' && (
          <>
            <p className="muted small" style={{ margin: 0 }}>
              상자를 열어 담긴 마음을 확인해 보세요
            </p>
            <button
              type="button"
              className="btn primary block"
              style={{ height: 52 }}
              onClick={() => {
                if (wide) row.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
                open(picked)
              }}
            >
              선물 개봉하기
            </button>
          </>
        )}
        {opening.status === 'opening' && (
          <p className="muted" style={{ margin: 0 }}>
            상자를 여는 중이에요
          </p>
        )}
        {opening.status === 'failed' && (
          <>
            <div className="notice warn w-full" role="alert">
              <Icon name="info" />
              <span>{openFailureMessage(opening.failure, openAt)}</span>
            </div>
            <button type="button" className="btn primary block" style={{ height: 52 }} onClick={() => open(picked)}>
              선물 개봉하기
            </button>
          </>
        )}
      </div>
    )

  return (
    <>
      <div className="deskcol openside">
        {multiple ? (
          <>
            <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
              상자를 눌러 열어 보세요
            </p>
            <div className="stack" ref={row}>
              {groups.map((g, gi) => (
                <section key={g.id} className="panel opengroup" aria-label={g.name}>
                  <h3 className="hand opengroup-title">{g.name}</h3>
                  {g.undelivered && <Undelivered />}
                  {g.boxes.length > 0 ? (
                    <div className="giftrow flex-wrap">{g.boxes.map((b, i) => renderBox(b, i, gi))}</div>
                  ) : (
                    <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
                      이번엔 도착한 선물이 없어요
                    </p>
                  )}
                </section>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="giftrow flex-wrap" ref={row}>
              {groups[0].boxes.map((b, i) => renderBox(b, i, 0))}
            </div>
            <p className="muted small" style={{ textAlign: 'center', margin: '-6px 0 0' }}>
              상자를 눌러 열어 보세요
            </p>
          </>
        )}
      </div>
      {wide ? (
        <div className="deskcol giftcontents">{stage}</div>
      ) : (
        sheetOpen && (
          <Sheet aria-label={pickedEntry.group.name} onClose={() => setSheetOpen(false)}>
            <form method="dialog" className="sheetclose">
              <button type="submit" aria-label="닫기" className="iconbtn">
                <Icon name="close" />
              </button>
            </form>
            <div className="stack giftsheet">{stage}</div>
          </Sheet>
        )
      )}
    </>
  )
}

// The desk layout's breakpoint in snow.css: the two columns side by side.
const WIDE = '(min-width: 960px) and (min-height: 600px)'

function useWide() {
  return useSyncExternalStore(
    (change) => {
      if (typeof matchMedia !== 'function') return () => {}
      const query = matchMedia(WIDE)
      query.addEventListener('change', change)
      return () => query.removeEventListener('change', change)
    },
    () => (typeof matchMedia === 'function' ? matchMedia(WIDE).matches : false),
    () => false,
  )
}

const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function GiftMusic({ videoId }: { videoId: string }) {
  const [song, setSong] = useState<GiftMusic['meta']>(() => cachedYoutubeMeta(videoId))
  useEffect(() => {
    const hit = cachedYoutubeMeta(videoId)
    if (hit) {
      setSong(hit)
      return
    }
    let stale = false
    // The title is not stored with the box, so it is looked up again; the player works without it.
    void lookupYoutube(`https://youtu.be/${videoId}`).then((r) => !stale && 'music' in r && setSong(r.music.meta))
    return () => {
      stale = true
    }
  }, [videoId])
  return <YoutubePlayer videoId={videoId} title={song?.title ?? null} author={song?.author} />
}

export function GiftContents({
  gift,
  groupName,
  initialTab,
  onTabChange,
}: {
  gift: OpenedGift
  groupName?: string
  initialTab?: GiftContentTab
  onTabChange?(tab: GiftContentTab): void
}) {
  const me = useAuth().profile
  // null while signing; a photo the bucket would not sign keeps its placeholder.
  const [photos, setPhotos] = useState<ReadonlyMap<string, string> | null>(() => cachedGiftPhotos(gift.photoPaths))
  const [zoomed, setZoomed] = useState<number | null>(null)
  const tabs = giftContentTabs(gift)
  const [tab, setTab] = useState<GiftContentTab>(() =>
    initialTab && tabs.includes(initialTab) ? initialTab : (tabs[0] ?? 'letter'),
  )
  const track = useRef<HTMLDivElement>(null)
  const tablist = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; startIdx: number; active: boolean } | null>(null)
  const dragged = useRef(false)
  const dragResetTimer = useRef<number | null>(null)
  const scrollTarget = useRef<number | null>(null)
  const scrollLockTimer = useRef<number | null>(null)
  const activeTab = tabs.includes(tab) ? tab : (tabs[0] ?? 'letter')
  const activeIdxRef = useRef(tabs.indexOf(activeTab))
  activeIdxRef.current = tabs.indexOf(activeTab)

  const clearScrollLock = () => {
    scrollTarget.current = null
    if (scrollLockTimer.current !== null) {
      clearTimeout(scrollLockTimer.current)
      scrollLockTimer.current = null
    }
  }

  useEffect(() => {
    onTabChange?.(activeTab)
  }, [activeTab, onTabChange])

  useLayoutEffect(() => {
    const el = track.current
    const idx = activeIdxRef.current
    if (el && idx > 0 && el.clientWidth) el.scrollLeft = idx * el.clientWidth
  }, [])

  useEffect(() => {
    const el = track.current
    if (!el) return
    const onScrollEnd = () => clearScrollLock()
    el.addEventListener('scrollend', onScrollEnd)
    let lastWidth = el.clientWidth
    const ro =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            const w = el.clientWidth
            if (!w || w === lastWidth) return
            lastWidth = w
            clearScrollLock()
            el.scrollLeft = Math.max(0, activeIdxRef.current) * w
          })
        : null
    ro?.observe(el)
    return () => {
      el.removeEventListener('scrollend', onScrollEnd)
      ro?.disconnect()
      clearScrollLock()
      if (dragResetTimer.current !== null) {
        clearTimeout(dragResetTimer.current)
        dragResetTimer.current = null
      }
    }
  }, [])

  useEffect(() => {
    let stale = false
    const hit = cachedGiftPhotos(gift.photoPaths)
    if (hit) {
      setPhotos(hit)
    } else {
      signGiftPhotos(gift.photoPaths).then(
        (urls) => !stale && setPhotos(urls),
        (e: unknown) => {
          console.error('gift photo signing failed', e)
          if (!stale) setPhotos(new Map())
        },
      )
    }
    if (gift.youtubeId) {
      preloadYoutubeApi()
      void lookupYoutube(`https://youtu.be/${gift.youtubeId}`).catch(() => {})
    }
    return () => {
      stale = true
    }
  }, [gift])

  const shown = gift.photoPaths.flatMap((path) => photos?.get(path) ?? [])

  function goTo(next: GiftContentTab) {
    setTab(next)
    const el = track.current
    const idx = tabs.indexOf(next)
    if (!el || idx < 0 || !el.clientWidth) return
    const left = idx * el.clientWidth
    if (Math.abs(el.scrollLeft - left) < 2) {
      clearScrollLock()
      return
    }
    if (prefersReducedMotion()) {
      clearScrollLock()
      el.scrollTo({ left, behavior: 'auto' })
      return
    }
    clearScrollLock()
    scrollTarget.current = left
    scrollLockTimer.current = window.setTimeout(clearScrollLock, 600)
    el.scrollTo({ left, behavior: 'smooth' })
  }

  const move = (delta: -1 | 1) => goTo(stepGiftTab(tabs, activeTab, delta))

  function onTabKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (tabs.length <= 1) return
    const delta = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : null
    if (delta === null) return
    e.preventDefault()
    const next = stepGiftTab(tabs, activeTab, delta)
    goTo(next)
    const nextIdx = tabs.indexOf(next)
    tablist.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIdx]?.focus()
  }

  function onSlideScroll() {
    const el = track.current
    if (!el || !el.clientWidth || drag.current?.active) return
    if (scrollTarget.current !== null) {
      if (Math.abs(el.scrollLeft - scrollTarget.current) < 2) clearScrollLock()
      return
    }
    const idx = Math.max(0, Math.min(tabs.length - 1, Math.round(el.scrollLeft / el.clientWidth)))
    const next = tabs[idx]
    if (next && next !== activeTab) setTab(next)
  }

  function onSlideDown(e: PointerEvent<HTMLDivElement>) {
    if (tabs.length <= 1 || e.pointerType !== 'mouse' || e.button !== 0) return
    if ((e.target as HTMLElement).closest('iframe')) return
    const el = track.current
    if (!el) return
    clearScrollLock()
    if (dragResetTimer.current !== null) {
      clearTimeout(dragResetTimer.current)
      dragResetTimer.current = null
    }
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, startIdx: tabs.indexOf(activeTab), active: false }
    dragged.current = false
  }

  function onSlideMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    const el = track.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return
      d.active = true
      dragged.current = true
      el.classList.add('dragging')
      el.setPointerCapture(e.pointerId)
    }
    el.scrollLeft = d.left - dx
  }

  function onSlideUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    const el = track.current
    drag.current = null
    if (!d?.active || !el) return
    el.classList.remove('dragging')
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
    dragResetTimer.current = window.setTimeout(() => {
      dragged.current = false
      dragResetTimer.current = null
    }, 0)
    const dx = e.clientX - d.x
    const baseIdx = d.startIdx >= 0 ? d.startIdx : tabs.indexOf(activeTab)
    const targetIdx =
      e.type === 'pointercancel'
        ? baseIdx
        : dx <= -40
          ? Math.min(tabs.length - 1, baseIdx + 1)
          : dx >= 40
            ? Math.max(0, baseIdx - 1)
            : baseIdx
    const next = tabs[targetIdx] ?? activeTab
    setTab(next)
    requestAnimationFrame(() => goTo(next))
  }

  function renderCategory(id: GiftContentTab) {
    if (id === 'letter' && gift.letter) {
      return (
        <div className="paper">
          <div className="to">To. {me?.nickname}</div>
          <p className="lines">{gift.letter}</p>
          <div className="from">from. {gift.sender.nickname}</div>
        </div>
      )
    }
    if (id === 'photo' && gift.photoPaths.length > 0) {
      return (
        <div className="giftphotos grid grid-cols-2" style={{ gap: 8 }}>
          {gift.photoPaths.map((path, i) => {
            const url = photos?.get(path)
            return url ? (
              <button
                key={path}
                type="button"
                className="photo border-0 bg-cover bg-center"
                aria-label={`사진 ${i + 1} 크게 보기`}
                style={{ backgroundImage: `url("${url}")`, cursor: 'zoom-in' }}
                onClick={() => setZoomed(shown.indexOf(url))}
              >
                <span className="zoomhint">
                  <Icon name="photo" />
                </span>
              </button>
            ) : (
              <div key={path} className="photo muted bg-white/5">
                사진
              </div>
            )
          })}
        </div>
      )
    }
    if (id === 'music' && gift.youtubeId) {
      return activeTab === 'music' ? <GiftMusic videoId={gift.youtubeId} /> : <div className="panel turntable" aria-hidden="true" />
    }
    return null
  }

  return (
    <>
      <div className="panel" style={{ textAlign: 'center' }}>
        {groupName && (
          <div className="muted small" style={{ marginBottom: 4 }}>
            {groupName}
          </div>
        )}
        <h2 className="hand" style={{ fontSize: 26, color: 'var(--accent)', margin: 0 }}>
          {openTitle(gift.kind, gift.sender.nickname)}
        </h2>
      </div>
      {/* One box for all the reply bar may float over: a sticky child of a grid is held inside its own cell. */}
      <div className="giftflow">
        {tabs.length > 1 && (
          <div className="gifttabs" onKeyDown={onTabKeyDown}>
            <button type="button" className="iconbtn" aria-label="이전 카테고리" onClick={() => move(-1)}>
              <Icon name="left" />
            </button>
            <div ref={tablist} className="seg grow" role="tablist" aria-label="선물 내용">
              {tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => goTo(id)}
                >
                  {GIFT_CONTENT_LABEL[id]}
                </button>
              ))}
            </div>
            <button type="button" className="iconbtn" aria-label="다음 카테고리" onClick={() => move(1)}>
              <Icon name="right" />
            </button>
          </div>
        )}
        {tabs.length > 1 ? (
          <div
            ref={track}
            className="giftslides"
            onScroll={onSlideScroll}
            onWheel={clearScrollLock}
            onTouchStart={clearScrollLock}
            onPointerDown={onSlideDown}
            onPointerMove={onSlideMove}
            onPointerUp={onSlideUp}
            onPointerCancel={onSlideUp}
            onClickCapture={(e) => {
              if (!dragged.current) return
              dragged.current = false
              if (dragResetTimer.current !== null) {
                clearTimeout(dragResetTimer.current)
                dragResetTimer.current = null
              }
              e.preventDefault()
              e.stopPropagation()
            }}
          >
            {tabs.map((id) => (
              <div
                key={id}
                className="giftslide giftpanel"
                role="tabpanel"
                aria-label={GIFT_CONTENT_LABEL[id]}
                aria-hidden={activeTab !== id}
                inert={activeTab !== id}
              >
                {renderCategory(id)}
              </div>
            ))}
          </div>
        ) : (
          <div className="giftpanel">{renderCategory(activeTab)}</div>
        )}
        <Reply boxId={gift.boxId} to={gift.sender.nickname} />
      </div>
      <ReportGift boxId={gift.boxId} />
      {zoomed !== null && shown[zoomed] && <PhotoZoom urls={shown} index={zoomed} onIndex={setZoomed} onClose={() => setZoomed(null)} />}
    </>
  )
}

// F9-04: a photo opens large, with previous and next when there are several.
function PhotoZoom({ urls, index, onIndex, onClose }: { urls: string[]; index: number; onIndex(i: number): void; onClose(): void }) {
  const many = urls.length > 1
  const step = (by: number) => onIndex((index + by + urls.length) % urls.length)
  return (
    <Modal aria-label="사진 크게 보기" onClose={onClose}>
      <div className="lightbox">
        <img src={urls[index]} alt="선물 사진" className="w-full object-contain" style={{ borderRadius: 16, maxHeight: '60vh' }} />
        <div className="row between" style={{ marginTop: 12 }}>
          {many ? (
            <button type="button" className="iconbtn" aria-label="이전 사진" onClick={() => step(-1)}>
              <Icon name="left" />
            </button>
          ) : (
            <span />
          )}
          <span className="muted small tnum">
            {index + 1} / {urls.length}
          </span>
          {many ? (
            <button type="button" className="iconbtn" aria-label="다음 사진" onClick={() => step(1)}>
              <Icon name="right" />
            </button>
          ) : (
            <span />
          )}
        </div>
        <button type="button" className="btn block" style={{ marginTop: 12 }} onClick={onClose}>
          닫기
        </button>
      </div>
    </Modal>
  )
}

type ReplyState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'closed' }
  | { status: 'writing'; sending: boolean; error: string | null }
  | { status: 'sent'; message: string }

function initialReplyState(boxId: string): ReplyState {
  const message = cachedReply(boxId)
  const config = peekAppConfig()
  if (message === undefined || !config) return { status: 'loading' }
  if (message !== null) return { status: 'sent', message }
  return reactionsClosed(new Date(), config.reactDeadlineAt)
    ? { status: 'closed' }
    : { status: 'writing', sending: false, error: null }
}

// One thank-you line per box (BE-11, P2). It cannot be changed once sent, so the form goes away.
// Writing is a bar that stays at the bottom of the screen while the letter scrolls, and the form opens in a sheet,
// so a long letter need not be read to its end to say thanks.
function Reply({ boxId, to }: { boxId: string; to: string }) {
  const [state, setState] = useState<ReplyState>(() => initialReplyState(boxId))
  const [draft, setDraft] = useState('')
  const [writing, setWriting] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (attempt === 0 && initialReplyState(boxId).status !== 'loading') return
    let stale = false
    const writing: ReplyState = { status: 'writing', sending: false, error: null }
    Promise.all([fetchReply(boxId), fetchAppConfig()]).then(
      ([message, config]) => {
        if (stale) return
        if (message !== null) return setState({ status: 'sent', message })
        setState(reactionsClosed(new Date(), config.reactDeadlineAt) ? { status: 'closed' } : writing)
      },
      (e: unknown) => {
        console.error('reply load failed', e)
        if (!stale) setState({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [boxId, attempt])

  // Past react_deadline_at the insert is refused, so no form is offered.
  if (state.status === 'loading' || state.status === 'closed') return null
  // Not a blank form: sending would then fail as "already replied" when a reply exists.
  if (state.status === 'error')
    return (
      <div className="notice warn row" role="alert">
        <span className="grow">답장을 불러오지 못했어요</span>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            setState({ status: 'loading' })
            setAttempt((n) => n + 1)
          }}
        >
          다시 시도
        </button>
      </div>
    )
  if (state.status === 'sent')
    return (
      <div className="panel">
        <h3>내 답장</h3>
        <div>{state.message}</div>
      </div>
    )

  const problem = validateReply(draft)
  async function send(e: FormEvent) {
    e.preventDefault()
    if (problem) return
    setState({ status: 'writing', sending: true, error: null })
    try {
      await sendReply(boxId, draft)
      setState({ status: 'sent', message: draft.trim() })
      toast('고마운 마음을 전했어요')
    } catch (err) {
      console.error('reply failed', err)
      setState({ status: 'writing', sending: false, error: replyFailureMessage(err) })
    }
  }

  return (
    <>
      <div className="replybar">
        <div className="grow">
          {to}님에게 고마워요 남기기
          <small>한 줄이면 충분해요 · {REPLY_MAX}자</small>
        </div>
        <button type="button" className="btn primary sm" onClick={() => setWriting(true)}>
          쓰기
        </button>
      </div>
      {writing && (
        <Sheet aria-labelledby="reply-title" onClose={() => setWriting(false)}>
          <h2 className="hand" id="reply-title">
            {to}님에게 고마워요
          </h2>
          <form onSubmit={send} className="stack">
            <label className="field">
              <span>
                고마워요 한 줄 ({REPLY_MAX}자)
                <span className={`count tnum ${problem === 'too_long' ? 'over' : ''}`}>
                  {countChars(draft.trim())} / {REPLY_MAX}
                </span>
              </span>
              <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="고마운 마음을 전해요" />
            </label>
            {state.error && (
              <p role="alert" className="small" style={{ color: 'var(--holly)', margin: 0 }}>
                {state.error}
              </p>
            )}
            <button type="submit" className="btn primary block" disabled={!!problem || state.sending}>
              보내기
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}

// F9-07: the recipient reports a box. The reasons open under the button and a tap sends at once. Whether this
// account reported the box before cannot be read back, so that shows only when a second report is refused.
function ReportGift({ boxId }: { boxId: string }) {
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ReportOutcome | 'failed' | null>(null)

  async function send(reason: ReportReason) {
    setBusy(true)
    const result = await reportGift(boxId, reason).catch((e: unknown) => {
      console.error('gift report failed', e)
      return 'failed' as const
    })
    setBusy(false)
    setPicking(false)
    setOutcome(result)
    toast(REPORT_MESSAGE[result])
  }

  if (reportSettled(outcome))
    return (
      <p role="status" className="muted small row justify-center" style={{ margin: 0, height: 44 }}>
        <Icon name="flag" style={{ width: 18 }} />
        {REPORT_MESSAGE[outcome]}
      </p>
    )
  return (
    <>
      <button
        type="button"
        className="btn block"
        style={{ background: 'transparent', borderColor: 'transparent', color: 'var(--muted)' }}
        aria-expanded={picking}
        onClick={() => setPicking(true)}
      >
        <Icon name="flag" />이 선물 신고
      </button>
      {picking && (
        <div className="reasons" role="group" aria-label="신고 사유">
          {REPORT_REASONS.map(({ id, label }) => (
            <button key={id} type="button" className="btn sm" disabled={busy} onClick={() => send(id)}>
              {label}
            </button>
          ))}
          <button type="button" className="btn sm" style={{ background: 'transparent' }} onClick={() => setPicking(false)}>
            취소
          </button>
        </div>
      )}
    </>
  )
}
