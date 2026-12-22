import { useEffect, useEffectEvent, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { FEATURES } from '../../config'
import { readColors } from '../../design/penColors'
import { Icon } from '../../design/Svg'
import { toast } from '../../design/toast'
import { Modal } from '../../design/ui'
import { resizeImage } from '../../lib/image'
import { formatKst } from '../../lib/kst'
import { countChars } from '../../lib/text'
import { useLetterFont } from '../../lib/useLetterFont'
import type { GiftCandidate, Member } from '../group/home'
import { Avatar } from '../tree/Avatar'
import { matchNickname, SEARCH_FROM } from '../group/search'
import { useNotifySheet, type NotifyPrompt } from '../notify/notify'
import { CopyLetter } from '../tree/CopyLetter'
import { deleteGift, giftFaceUrl, lookupYoutube, placeGift, removeGiftFace, signGiftPhotos, updateGift, uploadGiftFace, uploadGiftPhoto } from './api'
import {
  addSticker,
  DRAFT_PROBLEM_MESSAGE,
  draftProblem,
  forgetEntryDraft,
  GIFT_FAILURE,
  GIFT_PHOTO_EDGE,
  GIFT_PHOTO_MAX,
  giftColor,
  giftFailure,
  isOverBox,
  loadEntryDraft,
  PUT_MESSAGE,
  storeEntryDraft,
  toGiftBoxInput,
  type GiftBoxInput,
  type GiftDraft,
  type GiftFailure,
  type GiftKind,
  type GiftPhoto,
  type InsideTab,
  type YoutubeFailure,
} from './gift'
import { GiftBoxArt, GiftBoxStage, type Pen } from './GiftBoxArt'
import {
  BoxStep,
  DecoStep,
  GiftDrop,
  InsideTabs,
  LetterPane,
  MusicPane,
  PhotoPane,
  PutBox,
  type Putting,
} from './GiftSteps'
import { canGoTo, currentStep, followingStep, goToStep, goToStepId, nextStep, previousStep, startSteps, STEP_LABEL, type StepId } from './steps'
import { drawStroke, faceCanvas, PEN_COLORS_KEY, PEN_DEFAULTS, redoStroke, undoStroke, wiped, type Stroke } from './strokes'

// new and edit save through BE-07's RPCs and return to the group. entry is the all-manito box made before
// create_group or join_group: submit runs that call with the box and moves on, and throws to keep the user here.
// The entry box is kept in the browser under draftKey until it goes through or the deadline refuses it (F8-10);
// the caller asks for the notify channel once its own screens are done.
// ponytail: the caller shows entry mode as a step in its own state, so the browser back button leaves that page
// instead of returning to its form; push a history entry for the step if testers trip on it.
export type EditorMode =
  | {
      kind: 'new'
      groupId: string
      groupName: string
      // The house the gift was started from; null when the editor was opened without one.
      recipient: Member | null
      // With no house named, the members the 받는 사람 step lets the sender choose from.
      candidates: GiftCandidate[]
      hasManito: boolean
      prompt: NotifyPrompt
      deadlineAt?: Date
    }
  | {
      kind: 'edit'
      groupId: string
      groupName: string
      boxId: string
      giftKind: GiftKind
      recipient: Member | null
      deletable: boolean
      prompt: NotifyPrompt
      deadlineAt?: Date
      // The drawing the box is stored with, deleted once a save replaces it.
      face?: string | null
    }
  | { kind: 'entry'; draftKey: string; deadlineMessage: string; submit(box: GiftBoxInput): Promise<void>; cancel(): void }

// What the notify sheet hands back through router state after a trip to Kakao's consent screen.
// to: the member picked on the 받는 사람 step, when the address named none.
export type CarriedGift = { kind: GiftKind; box: GiftBoxInput; to?: string }

type Submit = { status: 'idle' } | { status: 'saving' } | { status: 'failed'; reason: GiftFailure }

type Lookup = { status: 'idle' } | { status: 'checking' } | { status: 'failed'; reason: YoutubeFailure }

type PhotoNote = 'over_limit' | 'unreadable' | null

// Picked photos preview from blob URLs; stored ones from signed URLs, which need no revoking.
const revokePreview = (p: GiftPhoto) => {
  if (p.preview?.startsWith('blob:')) URL.revokeObjectURL(p.preview)
}

const MANITO_LABEL = '🎁 마니또로 보내기 — 마감 후 그룹 안 한 명에게 가요'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const pngOf = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('drawing export failed'))), 'image/png'),
  )

export function GiftForm({
  mode,
  initial,
  initialKind,
  readOnly,
  resume = false,
}: {
  mode: EditorMode
  initial: GiftDraft
  initialKind: GiftKind
  readOnly: boolean
  // The box came back from the Kakao consent trip mid-save, so the save goes on.
  resume?: boolean
}) {
  useLetterFont()
  const navigate = useNavigate()
  const location = useLocation()
  const openNotifySheet = useNotifySheet()
  const auth = useAuth()
  const userId = auth.session?.user.id ?? ''
  const [draft, setDraft] = useState(() => (mode.kind === 'entry' && loadEntryDraft(mode.draftKey)) || initial)
  const [kind, setKind] = useState(initialKind)
  const [picked, setPicked] = useState<Member | null>(null)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })
  const [steps, setSteps] = useState(() => startSteps(mode.kind, { atCheck: resume }))
  const [tab, setTab] = useState<InsideTab>('letter')
  const [photoNote, setPhotoNote] = useState<PhotoNote>(null)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' })
  const [deco, setDeco] = useState<'draw' | 'sticker'>('draw')
  const [pen, setPen] = useState<Pen>(() => ({ tool: 'crayon', color: readColors(PEN_COLORS_KEY, PEN_DEFAULTS)[0], size: 1 }))
  const [redo, setRedo] = useState<Stroke[]>([])
  const [base, setBase] = useState<HTMLImageElement | null>(null)
  const [letterIn, setLetterIn] = useState(() => !!draft.letter.trim())
  const [putting, setPutting] = useState<Putting | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [dropDone, setDropDone] = useState<(() => void) | null>(null)
  // Slots held by picks still resizing, so a second pick cannot read a stale count and go past the limit.
  const resizing = useRef(0)
  const photos = useRef(draft.photos)
  const stage = useRef<HTMLDivElement>(null)
  const putTimers = useRef<number[]>([])
  // The PNG uploaded for these exact strokes, so a retry or a second press does not upload it again.
  const uploaded = useRef<{ strokes: Stroke[]; path: string | null } | null>(null)
  useEffect(() => {
    photos.current = draft.photos
  })
  useEffect(
    () => () => {
      photos.current.forEach(revokePreview)
      putTimers.current.forEach(clearTimeout)
    },
    [],
  )
  const draftKey = mode.kind === 'entry' ? mode.draftKey : null
  useEffect(() => {
    if (draftKey) storeEntryDraft(draftKey, draft)
  }, [draftKey, draft])

  // An entry box read back from the browser knows its photos by path only; without a preview they still send.
  const unsigned = useEffectEvent(() => draft.photos.flatMap((p) => (p.status === 'ready' && !p.preview ? [p.path] : [])))
  useEffect(() => {
    const paths = draftKey ? unsigned() : []
    if (paths.length === 0) return
    signGiftPhotos(paths).then(
      (urls) =>
        setDraft((d) => ({
          ...d,
          photos: d.photos.map((p) => (p.status === 'ready' && !p.preview ? { ...p, preview: urls.get(p.path) ?? null } : p)),
        })),
      (e: unknown) => console.error('gift photo signing failed', e),
    )
  }, [draftKey])

  // The stored drawing is a picture, not strokes. It is painted under new strokes, and has to load with CORS or
  // the canvas could not be exported again.
  const storedFace = draft.face
  useEffect(() => {
    if (!storedFace) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => setBase(img)
    img.onerror = () => console.error('gift face did not load', storedFace)
    img.src = giftFaceUrl(storedFace)
    return () => {
      img.onload = null
    }
  }, [storedFace])

  // save waits on the sheet the consent callback reopened, then saves. The state is cleared so a reload or a
  // revisit does not bring the box back.
  const resumeSave = useEffectEvent(() => {
    navigate(location.pathname + location.search, { replace: true, state: null })
    void save()
  })
  const resumed = useRef(false)
  useEffect(() => {
    if (!resume || resumed.current) return
    resumed.current = true
    resumeSave()
  }, [resume])

  // What the box shows on its wrapping: the stored picture until something is drawn over it.
  const art = useMemo(
    () =>
      draft.strokes.length ? (faceCanvas(draft.strokes, base)?.toDataURL('image/png') ?? '')
      : storedFace ? giftFaceUrl(storedFace)
      : '',
    [draft.strokes, base, storedFace],
  )

  const busy = submit.status === 'saving'
  // A rejection that a retry cannot fix keeps the letter readable for copying but sends nothing more.
  const kept = submit.status === 'failed' && GIFT_FAILURE[submit.reason].settled
  const locked = readOnly || busy || kept
  const problem = draftProblem(draft)
  const manitoTaken = mode.kind === 'new' && kind === 'manito' && mode.hasManito
  const tabs: InsideTab[] = [
    'letter',
    ...(FEATURES.photo ? (['photo'] as const) : []),
    ...(FEATURES.music ? (['music'] as const) : []),
  ]
  const candidates = mode.kind === 'new' ? mode.candidates : []
  const [query, setQuery] = useState('')
  const found = matchNickname(candidates, query, (c) => c.member.nickname)
  const recipient = mode.kind === 'entry' ? null : (mode.recipient ?? picked)
  const unpicked = mode.kind === 'new' && kind === 'designated' && !recipient
  const groupHome = mode.kind === 'entry' ? '' : `/groups/${mode.groupId}`
  const sentTo = mode.kind === 'edit' ? mode.giftKind : kind
  const done = recipient && sentTo === 'designated' ? `${groupHome}/members/${recipient.userId}` : groupHome
  const step = currentStep(steps)
  const following = followingStep(steps)

  function edit(next: Partial<GiftDraft>) {
    setDraft((d) => ({ ...d, ...next }))
    setSubmit({ status: 'idle' })
  }

  function move(next: typeof steps) {
    if (draft.letter.trim()) setLetterIn(true)
    setSteps(next)
    document.querySelector('main.view')?.scrollTo(0, 0)
  }

  function putInBox(item: InsideTab) {
    if (reducedMotion()) return toast(PUT_MESSAGE[item])
    putTimers.current.forEach(clearTimeout)
    setPutting({ kind: item, phase: 'open' })
    putTimers.current = [
      window.setTimeout(() => setPutting({ kind: item, phase: 'drop' }), 320),
      window.setTimeout(() => setPutting({ kind: item, phase: 'thud' }), 1150),
      window.setTimeout(() => {
        setPutting(null)
        toast(PUT_MESSAGE[item])
      }, 1500),
    ]
  }

  function dropSticker(id: string, clientX: number, clientY: number) {
    const box = stage.current!.getBoundingClientRect()
    const at = { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height }
    if (!isOverBox(at.x, at.y)) return toast('스티커는 상자 위에만 붙일 수 있어요')
    edit({ stickers: addSticker(draft.stickers, id, at) })
  }

  function sketch(next: { strokes: Stroke[]; redo: Stroke[] }) {
    edit({ strokes: next.strokes })
    setRedo(next.redo)
  }

  // Applies to a photo still in flight; a photo removed meanwhile stays removed.
  const setPhoto = (key: string, next: (preview: string) => GiftPhoto) =>
    setDraft((d) => ({
      ...d,
      photos: d.photos.map((p) => (p.key === key && p.status !== 'ready' ? next(p.preview) : p)),
    }))

  async function upload(key: string, jpeg: Blob) {
    try {
      const path = await uploadGiftPhoto(userId, jpeg)
      setPhoto(key, (preview) => ({ key, status: 'ready', preview, path }))
    } catch (e) {
      console.error('gift photo upload failed', e)
      setPhoto(key, (preview) => ({ key, status: 'failed', preview, jpeg }))
    }
  }

  async function pickPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    const room = Math.max(0, GIFT_PHOTO_MAX - draft.photos.length - resizing.current)
    setPhotoNote(files.length > room ? 'over_limit' : null)
    setSubmit({ status: 'idle' })
    const taken = files.slice(0, room)
    resizing.current += taken.length
    await Promise.all(
      taken.map(async (file, i) => {
        let jpeg: Blob
        try {
          jpeg = await resizeImage(file, GIFT_PHOTO_EDGE)
        } catch (err) {
          console.error('gift photo resize failed', err)
          setPhotoNote('unreadable')
          return
        } finally {
          resizing.current -= 1
        }
        const key = crypto.randomUUID()
        setDraft((d) => ({ ...d, photos: [...d.photos, { key, status: 'uploading', preview: URL.createObjectURL(jpeg) }] }))
        if (i === 0) putInBox('photo')
        await upload(key, jpeg)
      }),
    )
  }

  function retryPhoto(photo: Extract<GiftPhoto, { status: 'failed' }>) {
    setPhoto(photo.key, (preview) => ({ key: photo.key, status: 'uploading', preview }))
    void upload(photo.key, photo.jpeg)
  }

  async function checkYoutube() {
    if (!youtubeUrl.trim()) return
    setLookup({ status: 'checking' })
    const result = await lookupYoutube(youtubeUrl).catch((e: unknown) => {
      console.error('youtube lookup threw', e)
      return { failure: 'failed' as const }
    })
    if ('music' in result) {
      edit({ music: result.music })
      setYoutubeUrl('')
      setLookup({ status: 'idle' })
      putInBox('music')
    } else {
      setLookup({ status: 'failed', reason: result.failure })
    }
  }

  // The drawing's path as the box will store it: the stored one when nothing was drawn, else a fresh upload, or
  // null when the drawing was cleared.
  async function faceToSend(): Promise<string | null> {
    if (draft.strokes.length === 0) return draft.face
    if (uploaded.current?.strokes === draft.strokes) return uploaded.current.path
    // Without the stored picture under them, new strokes would be saved as the whole drawing and the old one lost.
    if (draft.face && !base && !wiped(draft.strokes)) throw new Error('the stored drawing has not loaded')
    const canvas = faceCanvas(draft.strokes, base)
    const path = canvas ? await uploadGiftFace(await pngOf(canvas)) : null
    const stale = uploaded.current?.path
    uploaded.current = { strokes: draft.strokes, path }
    if (stale) void removeGiftFace(stale)
    return path
  }

  const dropped = () => new Promise<void>((resolve) => (reducedMotion() ? resolve() : setDropDone(() => resolve)))

  async function save() {
    if (locked || problem || manitoTaken || unpicked) return
    setSubmit({ status: 'saving' })
    let face: string | null
    try {
      face = await faceToSend()
    } catch (e) {
      console.error('gift face upload failed', e)
      setSubmit({ status: 'failed', reason: giftFailure(e) })
      return
    }
    const box = toGiftBoxInput(draft, face)
    if (mode.kind !== 'entry' && mode.prompt === 'before_save') {
      if (!(await openNotifySheet())) return setSubmit({ status: 'idle' })
    }
    try {
      if (mode.kind === 'entry') {
        await mode.submit(box)
        forgetEntryDraft(mode.draftKey)
        return
      }
      if (mode.kind === 'new') {
        await placeGift(mode.groupId, kind, recipient?.userId ?? null, box)
        toast(kind === 'manito' || !recipient ? '마니또 선물을 놓았어요' : `${recipient.nickname}님의 집에 선물을 놓았어요`)
        await dropped()
      } else {
        await updateGift(mode.boxId, box)
        if (mode.face && mode.face !== face) await removeGiftFace(mode.face)
        toast('선물을 고쳤어요')
      }
      navigate(done, { replace: true })
    } catch (e) {
      console.error('gift save failed', e)
      const reason = giftFailure(e)
      // F5-03, F6-05: the deadline drops the stored entry box; a full group keeps it.
      if (mode.kind === 'entry' && reason === 'deadline_passed') forgetEntryDraft(mode.draftKey)
      if (GIFT_FAILURE[reason].settled) {
        setTab('letter')
        // No retry will use the upload, so it is not left behind.
        if (uploaded.current?.path) void removeGiftFace(uploaded.current.path)
        uploaded.current = null
      }
      setSubmit({ status: 'failed', reason })
      return
    }
    if (mode.prompt === 'after_save') void openNotifySheet()
  }

  async function remove() {
    if (mode.kind !== 'edit') return
    setConfirmingDelete(false)
    setSubmit({ status: 'saving' })
    try {
      await deleteGift(mode.boxId)
      if (mode.face) await removeGiftFace(mode.face)
      toast('선물을 취소했어요')
      navigate(done, { replace: true })
    } catch (e) {
      console.error('gift delete failed', e)
      setSubmit({ status: 'failed', reason: giftFailure(e) })
    }
  }

  const letterLength = countChars(draft.letter.trim())
  const failure =
    submit.status !== 'failed' ? null
    : mode.kind === 'entry' && submit.reason === 'deadline_passed' ? mode.deadlineMessage
    : GIFT_FAILURE[submit.reason].message
  const who =
    mode.kind === 'entry' ? '🎁 마니또 · 그룹 안 누군가'
    : sentTo === 'manito' || (mode.kind === 'new' && !recipient) ? '🎁 마니또 선물 · 마감 후 그룹 안 한 명'
    : `${recipient?.nickname ?? '알 수 없는 멤버'}님에게`
  const letterTo =
    mode.kind === 'entry' || (mode.kind === 'edit' && !mode.deletable) ? '나의 마니또에게'
    : sentTo === 'manito' || !recipient ? '받을 친구에게'
    : `${recipient.nickname}에게`

  const preview = (size: number) => (
    <div role="img" aria-label="꾸민 선물 상자">
      <GiftBoxArt boxColor={draft.boxColor} ribbonColor={draft.ribbonColor} stickers={draft.stickers} art={art} size={size} />
    </div>
  )

  const entryNotice = (
    <div className="notice">
      <Icon name="group" />
      <span>
        <b style={{ color: 'var(--ink)' }}>🎁 마니또 선물</b>
        <br />
        이 선물은 그룹 안 누군가에게 랜덤으로 가요. 다 만들면 그룹에 들어가요
      </span>
    </div>
  )

  const pane = (page: boolean): ReactNode =>
    tab === 'photo' ? (
      <PhotoPane
        photos={draft.photos}
        note={photoNote}
        locked={locked}
        onPick={pickPhotos}
        onRetry={retryPhoto}
        onRemove={(p) => {
          revokePreview(p)
          edit({ photos: draft.photos.filter((q) => q.key !== p.key) })
        }}
      />
    ) : tab === 'music' ? (
      <MusicPane
        music={draft.music}
        url={youtubeUrl}
        checking={lookup.status === 'checking'}
        failure={lookup.status === 'failed' ? lookup.reason : null}
        locked={locked}
        onUrl={(url) => {
          setYoutubeUrl(url)
          setLookup({ status: 'idle' })
        }}
        onCheck={() => void checkYoutube()}
        onRemove={() => edit({ music: null })}
      />
    ) : (
      <LetterPane
        letter={draft.letter}
        length={letterLength}
        to={letterTo}
        from={auth.profile?.nickname ?? ''}
        locked={locked}
        putLabel={page ? null : letterIn ? '고친 편지 다시 넣기' : '편지 넣기'}
        onChange={(letter) => edit({ letter })}
        onPut={() => {
          setLetterIn(true)
          putInBox('letter')
        }}
      />
    )

  // After the deadline, or once a save is refused for good: no steps, everything on one read-only page.
  if (readOnly || kept)
    return (
      <div className="pad stack">
        {preview(130)}
        {mode.kind === 'entry' ? (
          entryNotice
        ) : (
          <div className="panel row">
            <span className="muted small" style={{ flex: 'none' }}>
              받는 사람
            </span>
            <b className="grow" style={{ fontWeight: 500, textAlign: 'right' }}>
              {who}
            </b>
          </div>
        )}
        {tabs.length > 1 && <InsideTabs tabs={tabs} tab={tab} draft={draft} onTab={setTab} />}
        {pane(true)}
        {kept ? (
          <>
            <div className="notice warn" role="alert">
              <Icon name="info" />
              <span>{failure} · 쓰던 편지는 지우지 않고 남겨 뒀어요</span>
            </div>
            <CopyLetter letter={draft.letter} />
            {mode.kind === 'entry' && (
              <button type="button" className="btn block" onClick={mode.cancel}>
                취소
              </button>
            )}
          </>
        ) : (
          <div className="notice">
            <Icon name="lock" />
            <span>마감돼서 더 고칠 수 없어요</span>
          </div>
        )}
      </div>
    )

  const row = (label: string, value: ReactNode, fix: StepId | null) => (
    <div className="listrow">
      <span className="muted small" style={{ width: 64, flex: 'none' }}>
        {label}
      </span>
      <span className="grow">{value}</span>
      {fix && (
        <button type="button" className="btn sm" disabled={busy} onClick={() => move(goToStepId(steps, fix))}>
          고치기
        </button>
      )}
    </div>
  )
  const inside = [
    draft.letter.trim() && '편지',
    draft.photos.length > 0 && `사진 ${draft.photos.length}장`,
    draft.music && '음반 1곡',
  ].filter(Boolean)

  const body: Record<StepId, () => ReactNode> = {
    to: () =>
      mode.kind !== 'new' ? null : (
        <>
          <div className="panel" style={{ padding: '2px 14px' }}>
            <h3 style={{ margin: '10px 0 0' }}>받는 사람</h3>
            {recipient || candidates.length > 0 ? (
              (['designated', 'manito'] as const).map((k) => (
                <div key={k} style={k === 'designated' ? { borderBottom: '1px solid var(--line)' } : undefined}>
                  <label className="check">
                    <input
                      type="radio"
                      name="gift-kind"
                      checked={kind === k}
                      disabled={locked}
                      onChange={() => {
                        setKind(k)
                        setSubmit({ status: 'idle' })
                      }}
                    />
                    <span className="grow">
                      {k === 'manito' ? MANITO_LABEL : recipient ? `${recipient.nickname}님에게` : '친구를 골라서 보내기'}
                    </span>
                  </label>
                  {k === 'designated' && kind === 'designated' && candidates.length > 0 && (
                    <>
                      {candidates.length >= SEARCH_FROM && (
                        <input
                          type="search"
                          className="input"
                          style={{ marginBottom: 10 }}
                          placeholder="닉네임으로 찾기"
                          aria-label="받는 사람 찾기"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                      )}
                      {found.length === 0 && (
                        <p className="muted small" style={{ margin: '0 0 10px' }}>
                          그런 이름의 멤버가 없어요
                        </p>
                      )}
                      <div className="swatches" role="group" aria-label="받는 사람 고르기" style={{ padding: '0 0 10px' }}>
                        {found.map(({ member, sent }) => (
                          <button
                            key={member.userId}
                            type="button"
                            className="swatch"
                            aria-pressed={picked?.userId === member.userId}
                            disabled={locked || sent}
                            style={sent ? { opacity: 0.45 } : undefined}
                            onClick={() => {
                              setPicked(member)
                              setSubmit({ status: 'idle' })
                            }}
                          >
                            <span className="avatar" aria-hidden="true" style={{ width: 28, height: 28, fontSize: 12, overflow: 'hidden' }}>
                              <Avatar author={member} />
                            </span>
                            <span className="max-w-full truncate">{member.nickname}</span>
                            {sent && <span className="muted">이미 보냄</span>}
                          </button>
                        ))}
                      </div>
                      {candidates.some((c) => c.sent) && (
                        <p className="muted small" style={{ margin: '0 0 10px' }}>
                          한 친구에게는 선물을 하나만 놓을 수 있어요. 이미 놓은 선물은 그 친구의 집에서 고쳐요
                        </p>
                      )}
                    </>
                  )}
                </div>
              ))
            ) : (
              <p className="check" style={{ margin: 0 }}>
                <span className="grow">{MANITO_LABEL}</span>
              </p>
            )}
          </div>
          {manitoTaken && (
            <div className="notice warn" role="alert">
              <Icon name="info" />
              <span>이미 마니또 선물을 놓았어요</span>
            </div>
          )}
        </>
      ),
    box: () => <BoxStep draft={draft} disabled={locked} onEdit={edit} />,
    deco: () => (
      <DecoStep
        deco={deco}
        pen={pen}
        stickerCount={draft.stickers.length}
        canUndo={draft.strokes.length > 0}
        canRedo={redo.length > 0}
        canClear={art !== ''}
        disabled={locked}
        onDeco={setDeco}
        onPen={(next) => setPen((p) => ({ ...p, ...next }))}
        onUndo={() => sketch(undoStroke({ strokes: draft.strokes, redo }))}
        onRedo={() => sketch(redoStroke({ strokes: draft.strokes, redo }))}
        onClear={() => {
          sketch(drawStroke({ strokes: draft.strokes, redo }, { clear: true }))
          toast('그림을 모두 지웠어요. 되돌리기로 살릴 수 있어요')
        }}
        onSticker={(id) => edit({ stickers: addSticker(draft.stickers, id) })}
        onDropSticker={dropSticker}
      />
    ),
    inside: () => (
      <>
        {tabs.length > 1 && <InsideTabs tabs={tabs} tab={tab} draft={draft} onTab={setTab} />}
        {pane(false)}
      </>
    ),
    check: () => (
      <>
        <div className="panel" style={{ padding: '4px 14px' }}>
          {row('받는 사람', who, mode.kind === 'new' && (recipient || candidates.length > 0) ? 'to' : null)}
          {row('상자', `${giftColor('box', draft.boxColor).label} · 리본 ${giftColor('ribbon', draft.ribbonColor).label}`, 'box')}
          {row('꾸미기', `${art ? '그림 있음' : '그림 없음'} · 스티커 ${draft.stickers.length ? `${draft.stickers.length}개` : '없음'}`, 'deco')}
          {row('속', inside.length ? inside.join(' · ') : <span style={{ color: 'var(--holly)' }}>아직 비어 있어요</span>, 'inside')}
        </div>
        {failure && (
          <div className="notice warn" role="alert">
            <Icon name="info" />
            <span>{failure}</span>
          </div>
        )}
        {!failure && problem && (
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            {DRAFT_PROBLEM_MESSAGE[problem]}
          </p>
        )}
        <button type="button" className="btn primary block" onClick={save} disabled={locked || !!problem || manitoTaken}>
          {busy ? '저장 중…' : mode.kind === 'entry' ? '이 선물로 참여하기' : mode.kind === 'edit' ? '수정하기' : '보내기'}
        </button>
        {mode.kind === 'edit' &&
          (mode.deletable ? (
            <button type="button" className="btn block" style={{ color: 'var(--holly)' }} disabled={busy} onClick={() => setConfirmingDelete(true)}>
              선물 취소
            </button>
          ) : (
            <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
              마니또 선물은 고칠 수만 있고 취소할 수 없어요
            </p>
          ))}
        {mode.kind !== 'entry' && mode.deadlineAt && (
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            마감 {formatKst(mode.deadlineAt)}
          </p>
        )}
      </>
    ),
  }

  const back =
    steps.at > 0 ? (
      <button type="button" className="btn block" disabled={busy} onClick={() => move(previousStep(steps))}>
        이전
      </button>
    ) : mode.kind === 'entry' ? (
      <button type="button" className="btn block" disabled={busy} onClick={mode.cancel}>
        취소
      </button>
    ) : null

  return (
    <div className="pad stack deskwide giftedit">
      <div className="deskcol">
        {mode.kind === 'entry' && step !== 'check' && entryNotice}
        <ol className="gesteps" aria-label="꾸미기 단계">
          {steps.steps.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                aria-current={i === steps.at ? 'step' : undefined}
                disabled={busy || !canGoTo(steps, i)}
                className={i < steps.at ? 'done' : undefined}
                onClick={() => move(goToStep(steps, i))}
              >
                <b className="tnum">{i + 1}</b>
                <span>{STEP_LABEL[id]}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className={step === 'box' || step === 'deco' ? 'deskcol giftstage pinned' : 'deskcol giftstage'}>
        {step === 'deco' ? (
          <GiftBoxStage
            ref={stage}
            boxColor={draft.boxColor}
            ribbonColor={draft.ribbonColor}
            stickers={draft.stickers}
            strokes={draft.strokes}
            base={base}
            deco={deco}
            pen={pen}
            size={250}
            onStroke={(line) => sketch(drawStroke({ strokes: draft.strokes, redo }, line))}
            onStickers={(stickers) => edit({ stickers })}
          />
        ) : step === 'inside' ? (
          <PutBox
            putting={putting}
            tally={[
              { label: '✉️ 편지', on: letterIn && !!draft.letter.trim() },
              { label: draft.photos.length ? `📷 사진 ${draft.photos.length}` : '📷 사진', on: draft.photos.length > 0 },
              { label: '💿 음반', on: !!draft.music },
            ].filter((_, i) => tabs.includes((['letter', 'photo', 'music'] as const)[i]))}
          >
            {preview(150)}
          </PutBox>
        ) : (
          preview(step === 'box' ? 180 : 130)
        )}
      </div>
      <div className="deskcol deskcard">
        <h2 className="hand" style={{ fontSize: 24, margin: 0 }}>
          {steps.at + 1}. {STEP_LABEL[step]}
        </h2>
        {body[step]()}
        {following ? (
          <div className="row">
            {back}
            <button type="button" className="btn primary block" disabled={busy || (step === 'to' && (manitoTaken || unpicked))} onClick={() => move(nextStep(steps))}>
              다음 · {STEP_LABEL[following]}
            </button>
          </div>
        ) : (
          back
        )}
        {mode.kind === 'entry' && steps.at > 0 && (
          <button type="button" className="btn block" style={{ background: 'transparent', borderColor: 'transparent', color: 'var(--muted)' }} disabled={busy} onClick={mode.cancel}>
            취소
          </button>
        )}
      </div>
      {confirmingDelete && (
        <Modal aria-label="선물 취소" onClose={() => setConfirmingDelete(false)}>
          <h2 className="hand">이 선물을 삭제할까요?</h2>
          <p className="muted">마감 전이라 다시 만들 수 있어요</p>
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn block" onClick={() => setConfirmingDelete(false)}>
              닫기
            </button>
            <button type="button" className="btn primary block" onClick={remove}>
              확인
            </button>
          </div>
        </Modal>
      )}
      {dropDone && (
        <GiftDrop
          box={<GiftBoxArt boxColor={draft.boxColor} ribbonColor={draft.ribbonColor} stickers={draft.stickers} art={art} size={72} seed={3} />}
          onDone={dropDone}
        />
      )}
    </div>
  )
}
