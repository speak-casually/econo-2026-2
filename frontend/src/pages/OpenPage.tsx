import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { fetchReply, lookupYoutube, openGift, sendReply, signGiftPhotos } from '../features/gift/api'
import { GiftBoxThumb } from '../features/gift/GiftBox3D'
import { PackedGift } from '../features/gift/PackedGift'
import {
  openedDraft,
  openFailure,
  openFailureMessage,
  openTitle,
  REPLY_MAX,
  replyFailureMessage,
  validateReply,
  type OpenedGift,
  type OpenFailure,
} from '../features/gift/open'
import type { BoxArt } from '../features/gift/gift'
import { YoutubePlayer } from '../features/gift/YoutubePlayer'
import {
  fetchDraw,
  fetchGroup,
  fetchReceivedBoxes,
  fetchSentBoxes,
  findMyManitoBox,
  isUndelivered,
  sentToMembers,
  type BoxLook,
  type Group,
  type Member,
} from '../features/group/home'
import { Avatar } from '../features/tree/Avatar'
import { formatCountdown, useCountdown, type Countdown } from '../lib/countdown'
import { countChars } from '../lib/text'
import { fetchAppConfig, formatKst } from '../lib/time'
import { GroupLoader } from './GroupHomePage'

export type OpenData = {
  group: Group
  openAt: Date
  boxes: BoxLook[]
  // Who got the boxes I sent here, for the screen with nothing received.
  sentTo: Member[]
  undelivered: boolean
}

async function loadOpen(groupId: string, me: string): Promise<OpenData | null> {
  const [config, group, boxes, sent, draw] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchReceivedBoxes(groupId, me),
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
  const { group } = data
  return (
    <main className="flex flex-col gap-4 px-4 pb-8">
      <Link to={`/groups/${group.id}`} className="self-start text-sm text-subtle">
        ‹ 그룹 홈
      </Link>
      <h1 className="text-center text-xl font-bold">{group.name} · 받은 선물</h1>
      {data.undelivered && (
        <p role="status" className="rounded-lg bg-notice p-3 text-center text-sm">
          내 마니또 선물은 받을 친구가 없어 전달되지 않았어요
        </p>
      )}
      {!left.done ? (
        <Locked left={left} openAt={data.openAt} look={data.boxes[0]} />
      ) : data.boxes.length === 0 ? (
        <NothingReceived groupId={group.id} sentTo={data.sentTo} />
      ) : (
        <ReceivedBoxes initial={data.boxes} openAt={data.openAt} />
      )}
    </main>
  )
}

function Locked({ left, openAt, look }: { left: Countdown; openAt: Date; look: BoxLook | undefined }) {
  return (
    <section className="flex flex-col items-center gap-3 py-8 text-center">
      {look ? (
        <div className="relative w-32">
          <GiftBoxThumb art={look} />
          <span aria-hidden className="absolute inset-0 flex items-center justify-center text-4xl">
            🔒
          </span>
        </div>
      ) : (
        <>
          <span aria-hidden className="text-5xl">
            🔒
          </span>
          <p>아직 도착한 선물이 없어요</p>
        </>
      )}
      <p>{formatKst(openAt)}에 열 수 있어요</p>
      <p role="timer" aria-label="남은 시간" className="text-3xl font-bold tabular-nums">
        {formatCountdown(left)}
      </p>
    </section>
  )
}

// Opening day's saddest screen, so it points somewhere instead of ending on "nothing".
function NothingReceived({ groupId, sentTo }: { groupId: string; sentTo: Member[] }) {
  return (
    <section className="flex flex-col items-center gap-4 py-8 text-center">
      <span className="text-5xl" aria-hidden>
        🎄
      </span>
      <p>
        이번엔 도착한 선물이 없어요.
        {sentTo.length > 0 && ' 내가 보낸 선물은 친구들이 열어 보고 있어요'}
      </p>
      <div className="flex w-full flex-col gap-2">
        {sentTo.map((m) => (
          <Link
            key={m.userId}
            to={`/groups/${groupId}/members/${m.userId}`}
            className="rounded-lg border py-3 font-semibold"
          >
            {m.nickname}님에게 보낸 선물 보기
          </Link>
        ))}
        <Link to="/" className="btn-primary">
          공개 트리 보러 가기
        </Link>
      </div>
    </section>
  )
}

type Opening =
  | { status: 'idle' }
  | { status: 'opening'; boxId: string }
  | { status: 'failed'; boxId: string; failure: OpenFailure }
  | { status: 'opened'; gift: OpenedGift }

function ReceivedBoxes({ initial, openAt }: { initial: BoxLook[]; openAt: Date }) {
  const [boxes, setBoxes] = useState(initial)
  const [opening, setOpening] = useState<Opening>({ status: 'idle' })
  const selected = opening.status === 'idle' ? null : opening.status === 'opened' ? opening.gift.boxId : opening.boxId

  // Only the last box tapped may fill the card; an earlier answer arriving late is dropped.
  const settle = (boxId: string, next: Opening) =>
    setOpening((cur) => (cur.status === 'opening' && cur.boxId === boxId ? next : cur))

  async function open(boxId: string) {
    setOpening({ status: 'opening', boxId })
    try {
      const gift = await openGift(boxId)
      setBoxes((bs) => bs.map((b) => (b.id === boxId && !b.openedAt ? { ...b, openedAt: gift.openedAt } : b)))
      settle(boxId, { status: 'opened', gift })
    } catch (e) {
      console.error('open_gift failed', e)
      settle(boxId, { status: 'failed', boxId, failure: openFailure(e) })
    }
  }

  return (
    <>
      <ul className="flex gap-3 overflow-x-auto pt-8 pb-2">
        {boxes.map((b, i) => (
          <li key={b.id} className="w-24 shrink-0">
            <button
              type="button"
              aria-label={`선물 ${i + 1}${b.openedAt ? ', 열어 봄' : ''}`}
              aria-pressed={selected === b.id}
              onClick={() => open(b.id)}
              className={`w-full rounded-lg p-2 ${selected === b.id ? 'bg-primary-soft' : ''}`}
            >
              <GiftBoxThumb art={b} lid={b.openedAt ? 'held' : 'closed'} />
            </button>
          </li>
        ))}
      </ul>
      {opening.status === 'idle' && <p className="text-center text-subtle">상자를 눌러 열어 보세요</p>}
      {opening.status === 'opening' && <p className="text-center text-muted">상자를 여는 중이에요</p>}
      {opening.status === 'failed' && (
        <p role="alert" className="text-center text-danger">
          {openFailureMessage(opening.failure, openAt)}
        </p>
      )}
      {opening.status === 'opened' && (
        <GiftContents key={opening.gift.boxId} gift={opening.gift} art={boxes.find((b) => b.id === opening.gift.boxId)} />
      )}
    </>
  )
}

export function GiftContents({ gift, art }: { gift: OpenedGift; art: BoxArt | undefined }) {
  // null while signing; a photo the bucket would not sign keeps its placeholder.
  const [photos, setPhotos] = useState<ReadonlyMap<string, string> | null>(null)
  const [songTitle, setSongTitle] = useState<string | null>(null)
  const [zoomed, setZoomed] = useState<string | null>(null)

  useEffect(() => {
    let stale = false
    signGiftPhotos(gift.letterDrawingPath ? [...gift.photoPaths, gift.letterDrawingPath] : gift.photoPaths).then(
      (urls) => !stale && setPhotos(urls),
      (e: unknown) => {
        console.error('gift photo signing failed', e)
        if (!stale) setPhotos(new Map())
      },
    )
    // The title is not stored with the box, so it is looked up again; the player works without it.
    if (gift.youtubeId)
      void lookupYoutube(`https://youtu.be/${gift.youtubeId}`).then(
        (r) => !stale && 'music' in r && setSongTitle(r.music.meta?.title ?? null),
      )
    return () => {
      stale = true
    }
  }, [gift])

  return (
    <article className="flex flex-col gap-4 rounded-2xl border p-4">
      <header className="flex items-center gap-3">
        <span className="size-10 shrink-0 overflow-hidden rounded-full bg-avatar">
          <Avatar author={gift.sender} />
        </span>
        <h2 className="text-lg font-bold">{openTitle(gift.kind, gift.sender.nickname)}</h2>
      </header>
      {gift.layout && art ? (
        <PackedGift draft={openedDraft(gift, art, photos ?? new Map(), songTitle)} songTitle={songTitle} onZoom={setZoomed} />
      ) : (
        <PlainContents gift={gift} photos={photos} songTitle={songTitle} onZoom={setZoomed} />
      )}
      <Reply boxId={gift.boxId} />
      {zoomed && <PhotoZoom url={zoomed} onClose={() => setZoomed(null)} />}
    </article>
  )
}

// A gift from before the six steps, or one whose box is not at hand: the letter, the photos in a grid, the song.
function PlainContents({
  gift,
  photos,
  songTitle,
  onZoom,
}: {
  gift: OpenedGift
  photos: ReadonlyMap<string, string> | null
  songTitle: string | null
  onZoom(url: string): void
}) {
  return (
    <>
      {gift.letter && <p className="break-words whitespace-pre-wrap">{gift.letter}</p>}
      {gift.photoPaths.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {gift.photoPaths.map((path, i) => {
            const url = photos?.get(path)
            return (
              <li key={path} className="aspect-square overflow-hidden rounded-lg bg-field">
                {url ? (
                  <button type="button" aria-label={`사진 ${i + 1} 크게 보기`} onClick={() => onZoom(url)} className="size-full">
                    <img src={url} alt="" className="size-full object-cover" />
                  </button>
                ) : (
                  <span className="flex size-full items-center justify-center text-sm text-muted">사진</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {gift.youtubeId && <YoutubePlayer videoId={gift.youtubeId} title={songTitle} />}
    </>
  )
}

function PhotoZoom({ url, onClose }: { url: string; onClose(): void }) {
  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-label="사진 크게 보기"
      onClose={onClose}
      onClick={(e) => e.currentTarget.close()}
      className="m-auto w-full max-w-app bg-transparent p-0 backdrop:bg-backdrop"
    >
      <img src={url} alt="선물 사진" className="max-h-screen w-full object-contain" />
    </dialog>
  )
}

type ReplyState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'writing'; sending: boolean; error: string | null }
  | { status: 'sent'; message: string }

// One thank-you line per box (BE-11, P2). It cannot be changed once sent, so the form goes away.
function Reply({ boxId }: { boxId: string }) {
  const [state, setState] = useState<ReplyState>({ status: 'loading' })
  const [draft, setDraft] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    const writing: ReplyState = { status: 'writing', sending: false, error: null }
    fetchReply(boxId).then(
      (message) => !stale && setState(message === null ? writing : { status: 'sent', message }),
      (e: unknown) => {
        console.error('reply load failed', e)
        if (!stale) setState({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [boxId, attempt])

  if (state.status === 'loading') return null
  // Not a blank form: sending would then fail as "already replied" when a reply exists.
  if (state.status === 'error')
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        <p role="alert" className="text-danger">
          답장을 불러오지 못했어요
        </p>
        <button
          type="button"
          onClick={() => {
            setState({ status: 'loading' })
            setAttempt((n) => n + 1)
          }}
          className="shrink-0 rounded-lg border px-3 py-1"
        >
          다시 시도
        </button>
      </div>
    )
  if (state.status === 'sent')
    return (
      <p className="rounded-lg bg-primary-soft p-3 text-sm">
        <span className="block text-xs text-subtle">내 답장</span>
        {state.message}
      </p>
    )

  const problem = validateReply(draft)
  async function send(e: FormEvent) {
    e.preventDefault()
    if (problem) return
    setState({ status: 'writing', sending: true, error: null })
    try {
      await sendReply(boxId, draft)
      setState({ status: 'sent', message: draft.trim() })
    } catch (err) {
      console.error('reply failed', err)
      setState({ status: 'writing', sending: false, error: replyFailureMessage(err) })
    }
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-2">
      <label htmlFor="reply" className="text-sm font-semibold">
        고마워요 한 줄 ({REPLY_MAX}자)
      </label>
      <div className="flex gap-2">
        <input
          id="reply"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border bg-field px-3 py-2"
        />
        <button type="submit" disabled={!!problem || state.sending} className="shrink-0 btn-primary px-4">
          보내기
        </button>
      </div>
      <p className={`text-right text-xs ${problem === 'too_long' ? 'text-danger' : 'text-muted'}`}>
        {countChars(draft.trim())}/{REPLY_MAX}
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  )
}
