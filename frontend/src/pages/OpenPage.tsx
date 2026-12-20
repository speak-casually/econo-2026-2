import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useAppBarTitle } from '../app/chrome'
import { useAuth } from '../auth/auth'
import { forest, gift } from '../design/art'
import { Art, Icon, Snow } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal, Sheet } from '../design/ui'
import { fetchReceivedGifts, fetchReply, giftFaceUrl, lookupYoutube, openGift, reportGift, sendReply, signGiftPhotos, type ReceivedGift } from '../features/gift/api'
import type { GiftMusic } from '../features/gift/gift'
import { GiftBoxArt } from '../features/gift/GiftBoxArt'
import {
  boxButtonName,
  countdownParts,
  openFailure,
  openFailureMessage,
  openTitle,
  REPLY_MAX,
  REPORT_MESSAGE,
  replyFailureMessage,
  reportSettled,
  startingBox,
  validateReply,
  type OpenedGift,
  type OpenFailure,
  type ReportOutcome,
} from '../features/gift/open'
import { YoutubePlayer } from '../features/gift/YoutubePlayer'
import { fetchDraw, fetchGroup, fetchSentBoxes, findMyManitoBox, isUndelivered, sentToMembers, type Group, type Member } from '../features/group/home'
import { REPORT_REASONS, type ReportReason } from '../features/tree/api'
import { useCountdown, type Countdown } from '../lib/countdown'
import { countChars } from '../lib/text'
import { fetchAppConfig, formatKst, reactionsClosed } from '../lib/time'
import { GroupLoader } from './GroupHomePage'

export type OpenData = {
  group: Group
  openAt: Date
  boxes: ReceivedGift[]
  // Who got the boxes I sent here, for the screen with nothing received.
  sentTo: Member[]
  undelivered: boolean
}

async function loadOpen(groupId: string, me: string): Promise<OpenData | null> {
  const [config, group, boxes, sent, draw] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchReceivedGifts(groupId, me),
    fetchSentBoxes(me),
    fetchDraw(groupId),
  ])
  if (!group) return null
  return {
    group,
    openAt: config.openAt,
    boxes,
    sentTo: sentToMembers(sent, group),
    undelivered: isUndelivered(draw, findMyManitoBox(sent, groupId)),
  }
}

export function OpenPage() {
  const { groupId = '' } = useParams()
  const me = useAuth().profile?.id
  // Bumped when the countdown ends, so gifts sent while the page sat locked show up.
  const [round, setRound] = useState(0)
  if (!me) return null
  return (
    <GroupLoader key={`${groupId}:${round}`} load={() => loadOpen(groupId, me)}>
      {(data) => <OpenView data={data} onUnlock={() => setRound((n) => n + 1)} />}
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
        style={{ top: Math.round(height * 0.12), zIndex: 3, textShadow: '0 2px 14px rgb(5 9 18 / .9)' }}
      >
        {children}
      </div>
    </section>
  )
}

const Undelivered = () => (
  <div role="status" className="notice">
    <Icon name="info" />
    <span>내 마니또 선물은 받을 친구가 없어 전달되지 않았어요</span>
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
  const { group } = data
  if (!left.done) return <Locked left={left} data={data} />
  if (data.boxes.length === 0) return <NothingReceived data={data} />
  return (
    <div className="pad stack deskwide openpage">
      <h2 className="hand" style={{ fontSize: 26, textAlign: 'center', color: 'var(--accent)', margin: 0 }}>
        {group.name} · 받은 선물
      </h2>
      {data.undelivered && <Undelivered />}
      <ReceivedBoxes initial={data.boxes} openAt={data.openAt} />
    </div>
  )
}

// The row's first boxes are drawn larger, as if nearer.
const ROW_SIZES = [92, 74, 66]
const rowSize = (i: number) => ROW_SIZES[Math.min(i, ROW_SIZES.length - 1)]

const boxArt = (b: ReceivedGift, i: number) => (
  <GiftBoxArt
    boxColor={b.boxColor}
    ribbonColor={b.ribbonColor}
    stickers={b.stickers}
    art={b.face ? giftFaceUrl(b.face) : ''}
    size={rowSize(i)}
    seed={i + 20}
  />
)

function Locked({ left, data }: { left: Countdown; data: OpenData }) {
  const parts = countdownParts(left)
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
        {data.undelivered && <Undelivered />}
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
        {data.boxes.length > 0 ? (
          <div className="giftrow flex-wrap" role="img" aria-label="잠긴 선물">
            {data.boxes.map((b, i) => (
              <div key={b.id} className="giftbtn shrink-0">
                {boxArt(b, i)}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ textAlign: 'center', margin: 0 }}>
            아직 도착한 선물이 없어요
          </p>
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
  const { group, sentTo } = data
  return (
    <div className="desk deskstand">
      <SceneHeader height={230}>
        <h2 className="hand" style={{ fontSize: 30, color: 'var(--snow)', margin: 0, lineHeight: 1.5 }}>
          메리 크리스마스
        </h2>
        <div className="pen" style={{ fontSize: 22, color: 'var(--accent)' }}>
          {group.name}
        </div>
      </SceneHeader>
      <div className="pad stack" style={{ textAlign: 'center' }}>
        {data.undelivered && <Undelivered />}
        <div className="grid place-items-center opacity-55">
          <Art html={GREY_BOX} />
        </div>
        <div className="hand" style={{ fontSize: 24, lineHeight: 1.35 }}>
          이번엔 도착한 선물이 없어요.
          {sentTo.length > 0 && (
            <>
              <br />
              내가 보낸 선물은 친구들이 열어 보고 있어요
            </>
          )}
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {sentTo.length > 0 && '올해 마음을 건넨 것만으로도 충분히 따뜻한 크리스마스예요. '}
          공개 트리에 걸린 마음들도 둘러보세요.
        </p>
        {sentTo.map((m) => (
          <Link key={m.userId} to={`/groups/${group.id}/members/${m.userId}`} className="btn w-full">
            {m.nickname}님에게 보낸 선물 보기
          </Link>
        ))}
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

function ReceivedBoxes({ initial, openAt }: { initial: ReceivedGift[]; openAt: Date }) {
  const [params] = useSearchParams()
  const [start] = useState(() => startingBox(initial, params.get('box')))
  const [boxes, setBoxes] = useState(initial)
  const [picked, setPicked] = useState(start.id)
  // The box asked for from the house, else the first, is picked on arrival; one opened on an earlier visit shows without a tap.
  const [opening, setOpening] = useState<Opening>(() => (start.open ? { status: 'opening', boxId: start.id } : { status: 'idle' }))
  // Senders of the boxes opened in this visit, for the labels under the row.
  const [senders, setSenders] = useState<Record<string, string>>({})
  const row = useRef<HTMLDivElement>(null)

  function load(boxId: string) {
    // Only the last box asked for may fill the card; an earlier answer arriving late is dropped.
    const settle = (next: Opening) => setOpening((cur) => (cur.status === 'opening' && cur.boxId === boxId ? next : cur))
    return openGift(boxId).then(
      (gift) => {
        setBoxes((bs) => bs.map((b) => (b.id === boxId && !b.openedAt ? { ...b, openedAt: gift.openedAt } : b)))
        setSenders((s) => ({ ...s, [boxId]: gift.sender.nickname }))
        settle({ status: 'opened', gift })
      },
      (e: unknown) => {
        console.error('open_gift failed', e)
        settle({ status: 'failed', failure: openFailure(e) })
      },
    )
  }

  function open(boxId: string) {
    setOpening({ status: 'opening', boxId })
    void load(boxId)
  }

  function pick(box: ReceivedGift) {
    setPicked(box.id)
    // A box opened before shows its contents at once; a closed one waits for 상자 열기.
    if (box.openedAt) open(box.id)
    else setOpening({ status: 'idle' })
  }

  const loadFirst = useEffectEvent(() => {
    if (start.open) void load(start.id)
  })
  useEffect(() => loadFirst(), [])
  const wide = useWide()
  const music = opening.status === 'opened' ? opening.gift : null

  return (
    <>
      <div className="deskcol openside">
        <div className="giftrow flex-wrap" ref={row}>
          {boxes.map((b, i) => {
            const { shown, rest } = boxButtonName(b.kind, senders[b.id], i + 1, !!b.openedAt)
            return (
              <button
                key={b.id}
                type="button"
                className={`giftbtn shrink-0 [&_svg]:overflow-visible ${b.openedAt ? 'opened' : ''}`}
                aria-pressed={picked === b.id}
                onClick={() => pick(b)}
              >
                {boxArt(b, i)}
                <span>{shown}</span>
                <span className="sr-only">{rest}</span>
              </button>
            )
          })}
        </div>
        <p className="muted small" style={{ textAlign: 'center', margin: '-6px 0 0' }}>
          상자를 눌러 열어 보세요
        </p>
        {opening.status === 'idle' && (
          <button
            type="button"
            className="btn primary block"
            style={{ height: 52 }}
            onClick={() => {
              // This button goes away while the box opens; the box itself stays, with the contents after it.
              row.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
              open(picked)
            }}
          >
            상자 열기
          </button>
        )}
        {opening.status === 'opening' && (
          <p className="muted" style={{ textAlign: 'center', margin: 0 }}>
            상자를 여는 중이에요
          </p>
        )}
        {opening.status === 'failed' && (
          <div className="notice warn" role="alert">
            <Icon name="info" />
            <span>{openFailureMessage(opening.failure, openAt)}</span>
          </div>
        )}
        {/* A wide screen keeps the record beside the letter, in view while the letter scrolls. */}
        {wide && music?.youtubeId && <GiftMusic key={music.boxId} videoId={music.youtubeId} />}
      </div>
      {opening.status === 'opened' && (
        <div className="deskcol giftcontents">
          <GiftContents key={opening.gift.boxId} gift={opening.gift} musicHere={!wide} />
        </div>
      )}
    </>
  )
}

// The desk layout's breakpoint in snow.css: the two columns side by side.
const WIDE = '(min-width: 1024px) and (min-height: 600px)'

function useWide() {
  return useSyncExternalStore(
    (change) => {
      const query = matchMedia(WIDE)
      query.addEventListener('change', change)
      return () => query.removeEventListener('change', change)
    },
    () => matchMedia(WIDE).matches,
    () => false,
  )
}

function GiftMusic({ videoId }: { videoId: string }) {
  const [song, setSong] = useState<GiftMusic['meta']>(null)
  useEffect(() => {
    let stale = false
    // The title is not stored with the box, so it is looked up again; the player works without it.
    void lookupYoutube(`https://youtu.be/${videoId}`).then((r) => !stale && 'music' in r && setSong(r.music.meta))
    return () => {
      stale = true
    }
  }, [videoId])
  return <YoutubePlayer videoId={videoId} title={song?.title ?? null} author={song?.author} />
}

// The letter comes first. On a phone the record follows the photos; on a wide screen it sits in the left column.
function GiftContents({ gift, musicHere }: { gift: OpenedGift; musicHere: boolean }) {
  const me = useAuth().profile
  // null while signing; a photo the bucket would not sign keeps its placeholder.
  const [photos, setPhotos] = useState<ReadonlyMap<string, string> | null>(null)
  const [zoomed, setZoomed] = useState<number | null>(null)

  useEffect(() => {
    let stale = false
    signGiftPhotos(gift.photoPaths).then(
      (urls) => !stale && setPhotos(urls),
      (e: unknown) => {
        console.error('gift photo signing failed', e)
        if (!stale) setPhotos(new Map())
      },
    )
    return () => {
      stale = true
    }
  }, [gift])

  const shown = gift.photoPaths.flatMap((path) => photos?.get(path) ?? [])

  return (
    <>
      <div className="panel" style={{ textAlign: 'center' }}>
        <h2 className="hand" style={{ fontSize: 26, color: 'var(--accent)', margin: 0 }}>
          {openTitle(gift.kind, gift.sender.nickname)}
        </h2>
      </div>
      {/* One box for all the reply bar may float over: a sticky child of a grid is held inside its own cell. */}
      <div className="giftflow">
        {gift.letter && (
          <div className="paper">
            <div className="to">To. {me?.nickname}</div>
            <p className="lines">{gift.letter}</p>
            <div className="from">from. {gift.sender.nickname}</div>
          </div>
        )}
        {gift.photoPaths.length > 0 && (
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
        )}
        {musicHere && gift.youtubeId && <GiftMusic videoId={gift.youtubeId} />}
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

// One thank-you line per box (BE-11, P2). It cannot be changed once sent, so the form goes away.
// Writing is a bar that stays at the bottom of the screen while the letter scrolls, and the form opens in a sheet,
// so a long letter need not be read to its end to say thanks.
function Reply({ boxId, to }: { boxId: string; to: string }) {
  const [state, setState] = useState<ReplyState>({ status: 'loading' })
  const [draft, setDraft] = useState('')
  const [writing, setWriting] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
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
