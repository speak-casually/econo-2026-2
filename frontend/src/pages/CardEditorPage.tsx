import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { OCCASION } from '../lib/occasion'
import { AppBarExtra } from '../app/chrome'
import { useAuth } from '../auth/auth'
import { fetchGroup, houseHref } from '../features/group/home'
import { sticker as stickerArt } from '../design/art'
import { StickerPick } from '../design/StickerPick'
import { Art, Icon } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal } from '../design/ui'
import {
  cardImageUrl,
  createCard,
  deleteCard,
  downloadCardImage,
  fetchCard,
  fetchMyCardAt,
  keptCard,
  updateCard,
  type CardPlace,
  type TreeCard,
} from '../features/tree/api'
import {
  CARD_TEMPLATES,
  cardTemplate,
  LETTER_MAX,
  LETTER_PROBLEM_MESSAGE,
  SAVE_FAILURE_MESSAGE,
  saveFailure,
  validateLetter,
  type LetterProblem,
  type SaveFailure,
} from '../features/tree/card'
import { CardFace, PaperGrain, StickerMarks } from '../features/tree/CardPreview'
import { cardHref } from '../features/tree/cardPlace'
import { DrawCanvas } from '../features/tree/DrawCanvas'
import {
  addStep,
  baseArt,
  carriedDraft,
  DRAW_BASES,
  firstDraft,
  liveStrokes,
  PALETTE,
  PEN_COLORS_KEY,
  PEN_SIZES,
  pictureChange,
  redo,
  renderDrawing,
  templateArt,
  TOOLS,
  undo,
  type CardDraft,
  type History,
  type Pen,
} from '../features/tree/drawing'
import { StickerLayer } from '../features/tree/StickerLayer'
import { PenColors } from '../design/PenColors'
import { readColors } from '../design/penColors'
import {
  addSticker,
  CARD_STICKERS,
  STICKER_FULL_MESSAGE,
  STICKER_MAX,
  type StickerId,
} from '../features/tree/stickers'
import { fetchNotifySettings, hasSentGift, notifyPrompt, useNotifySheet, type NotifyPrompt } from '../features/notify/notify'
import { copyText } from '../lib/toss'
import { countChars } from '../lib/text'
import { NOT_OPEN_MESSAGE } from '../lib/errors'
import { fetchAppConfig, isBeforeOpen } from '../lib/time'
import { useLetterFont } from '../lib/useLetterFont'

type EditorLoad =
  | { status: 'loading' }
  | { status: 'error' }
  // Not my group, or nobody in it lives there.
  | { status: 'no_house' }
  | { status: 'not_open'; place: CardPlace }
  | { status: 'closed'; place: CardPlace; cardId?: string }
  | { status: 'redirect'; to: string }
  | { status: 'ready'; card: TreeCard | null; place: CardPlace; prompt: NotifyPrompt | Promise<NotifyPrompt> }

type Submit =
  | { status: 'idle' }
  | { status: 'invalid'; problem: LetterProblem }
  | { status: 'saving' }
  | { status: 'failed'; reason: SaveFailure }

type Side = 'front' | 'back'

// The notify prompt is extra: when what it needs fails to load, the editor opens without it.
const noPrompt = (e: unknown) => {
  console.error('notify prompt load failed', e)
  return null
}

// at: the card to edit, or the house to hang a new one in.
type EditorTarget = { id: string } | CardPlace

async function loadEditor(at: EditorTarget, userId: string, isAdmin: boolean): Promise<EditorLoad> {
  if (!('id' in at)) {
    const [config, group, myCardId, settings, sentGift] = await Promise.all([
      fetchAppConfig(),
      fetchGroup(at.groupId),
      fetchMyCardAt(userId, at),
      fetchNotifySettings(userId).catch(noPrompt),
      hasSentGift(userId).catch(noPrompt),
    ])
    if (!group?.members.some((m) => m.userId === at.houseId)) return { status: 'no_house' }
    // Nobody hangs a card at their own house.
    if (at.houseId === userId) return { status: 'redirect', to: houseHref(at.groupId, at.houseId) }
    if (myCardId) return { status: 'redirect', to: `/cards/${myCardId}/edit` }
    if (isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin)) return { status: 'not_open', place: at }
    if (new Date() >= config.treeDeadlineAt) return { status: 'closed', place: at }
    return { status: 'ready', card: null, place: at, prompt: sentGift === null ? null : notifyPrompt(settings, config, sentGift) }
  }
  // Only a save needs the settings, and a card that was just on screen is not loaded again, so its editor opens at once.
  const settings = fetchNotifySettings(userId).catch(noPrompt)
  const kept = keptCard(at.id)
  const [config, card] = await Promise.all([fetchAppConfig(), kept?.fresh ? kept.card : fetchCard(at.id)])
  if (card?.userId !== userId) return { status: 'redirect', to: `/cards/${at.id}` }
  if (isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin)) return { status: 'not_open', place: card }
  // Past the deadline the card can't be edited, but the owner may still delete it.
  if (new Date() >= config.treeDeadlineAt) return { status: 'closed', place: card, cardId: card.id }
  return { status: 'ready', card, place: card, prompt: settings.then((s) => notifyPrompt(s, config, true)) }
}

export function CardEditorPage() {
  const { id, groupId = '', userId: houseId = '' } = useParams()
  const { session } = useAuth()
  if (!session) return null
  // Remount from a new card to its edit screen so no load or draft state carries over.
  const isAdmin = session.user.app_metadata.role === 'admin'
  return <CardEditor key={`${session.user.id}:${id ?? `${groupId}:${houseId}`}`} id={id} groupId={groupId} houseId={houseId} userId={session.user.id} isAdmin={isAdmin} />
}

function CardEditor({ id, groupId, houseId, userId, isAdmin }: { id: string | undefined; groupId: string; houseId: string; userId: string; isAdmin: boolean }) {
  useLetterFont()
  const location = useLocation()
  const [load, setLoad] = useState<EditorLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    loadEditor(id ? { id } : { groupId, houseId }, userId, isAdmin).then(
      (next) => !stale && setLoad(next),
      (e) => {
        console.error('card editor load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [id, groupId, houseId, userId, isAdmin, attempt])

  switch (load.status) {
    case 'loading':
      return <p className="pad muted" style={{ textAlign: 'center', paddingTop: 64 }}>카드를 불러오는 중이에요</p>
    case 'error':
      return (
        <Stop title="카드를 불러오지 못했어요">
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            다시 시도
          </button>
        </Stop>
      )
    case 'no_house':
      return (
        <Stop title="카드를 걸 수 없는 집이에요" text="같은 그룹에 있는 친구의 집에만 걸 수 있어요">
          <Link to="/groups" className="btn primary" style={{ padding: '0 22px' }}>
            그룹으로
          </Link>
        </Stop>
      )
    case 'not_open':
      return (
        <Stop title={NOT_OPEN_MESSAGE} text={`${OCCASION.notOpenFrom}카드를 걸 수 있어요`}>
          <Link to={houseHref(load.place.groupId, load.place.houseId)} className="btn primary" style={{ padding: '0 22px' }}>
            집으로 가기
          </Link>
        </Stop>
      )
    case 'closed':
      return (
        <Stop title={SAVE_FAILURE_MESSAGE.closed} text="걸린 마음들은 계속 볼 수 있어요">
          <Link to={houseHref(load.place.groupId, load.place.houseId)} className="btn primary" style={{ padding: '0 22px' }}>
            집으로 가기
          </Link>
          {load.cardId && <DeleteCard cardId={load.cardId} place={load.place} />}
        </Stop>
      )
    case 'redirect':
      // Keep a carried draft: a new card's screen sends to the card another tab made, which then resumes the save.
      return <Navigate to={load.to} replace state={location.state} />
    case 'ready':
      return <CardForm card={load.card} place={load.place} userId={userId} prompt={load.prompt} />
  }
}

function Stop({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <div className="pad" style={{ minHeight: '70%', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 12, textAlign: 'center' }}>
      <span style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgb(var(--lift) / .06)', color: 'var(--accent)' }}>
        <Icon name="lock" width={22} height={22} />
      </span>
      <div className="hand" style={{ fontSize: 28 }}>{title}</div>
      {text && <p className="muted" style={{ margin: 0, maxWidth: 280 }}>{text}</p>}
      {children}
    </div>
  )
}

const submitMessage = (submit: Submit): string | null =>
  submit.status === 'invalid' ? LETTER_PROBLEM_MESSAGE[submit.problem]
  : submit.status === 'failed' ? SAVE_FAILURE_MESSAGE[submit.reason]
  : null

type Mode = 'template' | 'draw' | 'sticker'

const MODES: readonly { id: Mode; label: string }[] = [
  { id: 'template', label: '기본 카드' },
  { id: 'draw', label: '직접 그리기' },
  { id: 'sticker', label: '스티커' },
]

const Stroked = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

function CardForm({ card, place, userId, prompt }: { card: TreeCard | null; place: CardPlace; userId: string; prompt: NotifyPrompt | Promise<NotifyPrompt> }) {
  const navigate = useNavigate()
  const location = useLocation()
  const openNotifySheet = useNotifySheet()
  const nickname = useAuth().profile?.nickname ?? card?.author.nickname
  const [carried] = useState(() => carriedDraft(location.state))
  const [{ steps: firstSteps, ...first }] = useState(() => firstDraft(card, carried))
  const [draft, setDraft] = useState<Omit<CardDraft, 'steps'>>(first)
  const [history, setHistory] = useState<History>({ done: firstSteps, undone: [] })
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })
  const [side, setSide] = useState<Side>('front')
  const [mode, setMode] = useState<Mode>('template')
  const [pen, setPen] = useState<Pen>(() => ({ tool: 'crayon', color: readColors(PEN_COLORS_KEY, PALETTE)[0], size: 1 }))
  const [preview, setPreview] = useState<'closed' | Side>('closed')
  const [deleting, setDeleting] = useState(false)

  const busy = submit.status === 'saving' || deleting
  // When the deadline, an existing card or a deleted one rejects a save, the letter stays readable for copying but
  // nothing can be sent.
  const kept = submit.status === 'failed' && (submit.reason === 'closed' || submit.reason === 'duplicate' || submit.reason === 'gone')
  const duplicate = submit.status === 'failed' && submit.reason === 'duplicate'
  const gone = submit.status === 'failed' && submit.reason === 'gone'
  const letterError = submit.status === 'invalid' || (submit.status === 'failed' && (submit.reason === 'banned' || submit.reason === 'invalid'))
  // An unknown stored id previews as the fallback, so mark that tile; the stored id is saved until another is picked.
  const shownTemplate = cardTemplate(draft.template).id
  const strokes = liveStrokes(history.done)

  function edit(next: Partial<Omit<CardDraft, 'steps'>>) {
    setDraft((d) => ({ ...d, ...next }))
    setSubmit({ status: 'idle' })
  }

  function editHistory(change: (h: History) => History) {
    setHistory(change)
    setSubmit({ status: 'idle' })
  }

  // The first visit to 직접 그리기 starts on a blank night sky, not on the template's art. Only the first: after
  // that the base is the one picked.
  const drew = useRef(false)

  // Stickers are keyed by place, so taking off the last one removes the focused button and focus falls to <body>.
  // It moves to the sticker now last, or to the pressed 꾸미기 방식 button when none is left.
  const front = useRef<HTMLDivElement>(null)
  const modes = useRef<HTMLDivElement>(null)
  const stickerCount = useRef(draft.stickers.length)
  useEffect(() => {
    const fewer = draft.stickers.length < stickerCount.current
    stickerCount.current = draft.stickers.length
    if (!fewer || document.activeElement !== document.body) return
    const left = front.current?.querySelectorAll<HTMLElement>('.stk')
    ;(left?.[left.length - 1] ?? modes.current?.querySelector<HTMLElement>('[aria-pressed="true"]'))?.focus()
  }, [draft.stickers.length])
  function showMode(next: Mode) {
    setMode(next)
    if (next !== 'draw' || drew.current) return
    drew.current = true
    if (draft.base === 'template' && !strokes.length) edit({ base: 'night' })
  }

  function stick(id: StickerId, x = 0.2 + Math.random() * 0.6, y = 0.15 + Math.random() * 0.7) {
    const added = addSticker(draft.stickers, { id, x, y })
    if (added.full) toast(STICKER_FULL_MESSAGE)
    else edit({ stickers: added.list })
  }

  function dropSticker(id: StickerId, clientX: number, clientY: number) {
    const box = front.current!.getBoundingClientRect()
    const x = (clientX - box.left) / box.width
    const y = (clientY - box.top) / box.height
    if (x < 0 || x > 1 || y < 0 || y > 1) return toast('스티커는 카드 위에만 붙일 수 있어요')
    stick(id, x, y)
  }

  async function picture(): Promise<Blob | string | null> {
    const change = pictureChange(draft.base, history.done)
    if (change === 'none') return null
    const saved = card?.drawingPath ?? null
    if (change === 'keep') return saved
    return renderDrawing(draft.base === 'saved' ? await downloadCardImage({ id: card!.id, drawingPath: saved! }) : baseArt(draft.base, draft.template, false), history.done)
  }

  async function save() {
    const problem = validateLetter(draft.letter)
    if (problem) {
      setSubmit({ status: 'invalid', problem })
      setSide('back')
      return
    }
    setSubmit({ status: 'saving' })
    const ask = await prompt
    if (ask === 'before_save' && !(await openNotifySheet())) return setSubmit({ status: 'idle' })
    try {
      const input = { template: draft.template, letter: draft.letter, stickers: draft.stickers, drawing: await picture() }
      let savedId = card?.id
      if (card) await updateCard(card, input)
      else savedId = await createCard(userId, place, input)
      toast(card ? '카드를 고쳤어요' : '트리에 카드를 걸었어요')
      // Back to the card's own entry, as a second one would take Back two presses to leave.
      if (card && location.state?.fromCard) navigate(-1)
      else navigate(houseHref(place.groupId, place.houseId) + cardHref(savedId!, true), { replace: true })
      if (ask === 'after_save') void openNotifySheet()
    } catch (e) {
      const reason = saveFailure(e)
      console.error('card save failed', e)
      // Every known rejection concerns the letter or keeps it for copying, so show it.
      if (reason !== 'failed') setSide('back')
      setSubmit({ status: 'failed', reason })
    }
  }

  // A carried draft means a save stopped for Kakao consent. It goes on: save waits on the sheet the consent
  // callback reopened, then saves. The state is cleared so a reload or a revisit does not bring the draft back.
  const resumeSave = useEffectEvent(() => {
    navigate(location.pathname + location.search, { replace: true, state: null })
    void save()
  })
  const resumed = useRef(false)
  useEffect(() => {
    if (!carried || resumed.current) return
    resumed.current = true
    resumeSave()
  }, [carried])

  async function goToMyCard() {
    const myCardId = await fetchMyCardAt(userId, place).catch((e) => {
      console.error('my card lookup failed', e)
      return null
    })
    navigate(myCardId ? `/cards/${myCardId}` : houseHref(place.groupId, place.houseId))
  }

  function copyLetter() {
    Promise.resolve()
      .then(() => copyText(draft.letter))
      .then(
        () => toast('편지를 복사했어요'),
        () => toast('복사하지 못했어요. 편지를 길게 눌러 직접 복사해 주세요'),
      )
  }

  const message = submitMessage(submit)
  const length = countChars(draft.letter.trim())
  const remove = card && <DeleteCard cardId={card.id} place={place} disabled={submit.status === 'saving'} onDeleting={setDeleting} />

  if (kept)
    return (
      <div className="pad stack">
        <div className="notice warn" role="alert">
          <Icon name="info" />
          <span>
            {message}
            <br />
            <span className="muted small">쓰던 편지는 지우지 않고 남겨 뒀어요</span>
          </span>
        </div>
        <div className="field">
          <span>쓰던 편지</span>
          <div className="paper">
            <div className="to">{OCCASION.letterHead}</div>
            <p className="lines">{draft.letter}</p>
            {nickname && <div className="from">from. {nickname}</div>}
          </div>
        </div>
        <div className="row">
          <button type="button" className="btn block" onClick={copyLetter}>
            <Icon name="copy" />
            편지 복사
          </button>
          {duplicate && (
            <button type="button" className="btn primary block" onClick={goToMyCard}>
              내 카드 보기
            </button>
          )}
        </div>
        {!gone && remove}
      </div>
    )

  // The card's front without the strokes: the picture it already has, or the chosen base.
  const base =
    draft.base === 'saved' ? (
      <>
        <img src={cardImageUrl(card!.drawingPath!)} alt="" className="absolute inset-0 size-full" />
        <PaperGrain />
      </>
    ) : (
      <Art html={baseArt(draft.base, draft.template)} />
    )
  const inkless = pen.tool === 'eraser'

  return (
    <div className="pad stack deskwide cardedit">
      <AppBarExtra>
        <button type="button" className="btn sm primary" onClick={() => setPreview('front')}>
          미리보기
        </button>
      </AppBarExtra>

      <div className="deskcol">
        <div className="seg" role="group" aria-label="면" style={{ width: '100%', maxWidth: 200, margin: '0 auto' }}>
          {(['front', 'back'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
              {s === 'front' ? '앞면' : '뒷면(편지)'}
            </button>
          ))}
        </div>
        {side === 'front' ? (
          <div ref={front} className={`edcanvas${mode === 'draw' ? ' drawing' : ''}`}>
            {base}
            <DrawCanvas
              aria-label="그림 그리는 곳"
              steps={history.done}
              pen={mode === 'draw' && !busy ? pen : undefined}
              onStroke={(stroke) => editHistory((h) => addStep(h, stroke))}
            />
            {mode === 'draw' && !strokes.length && <div className="drawhint">손가락이나 마우스로 그려 보세요</div>}
            <StickerLayer
              stickers={draft.stickers}
              locked={mode === 'draw' || busy}
              onEdit={(change) => edit({ stickers: change(draft.stickers) })}
            />
          </div>
        ) : (
          <div className="field">
            <span>
              <label htmlFor="letter">편지</label>
              <span className={`count tnum${length > LETTER_MAX ? ' over' : ''}`}>
                {length}/{LETTER_MAX}
              </span>
            </span>
            <div className="paper">
              <div className="to">{OCCASION.letterHead}</div>
              {/* No maxLength: it counts UTF-16 units and would cut emoji letters short; validateLetter enforces 300 code points. */}
              <textarea
                id="letter"
                className="lines"
                value={draft.letter}
                onChange={(e) => edit({ letter: e.target.value })}
                readOnly={busy}
                aria-invalid={letterError || undefined}
                aria-describedby={letterError ? 'card-error' : undefined}
                rows={8}
                placeholder="트리에 걸 편지를 써 주세요"
              />
              {nickname && <div className="from">from. {nickname}</div>}
            </div>
          </div>
        )}
      </div>

      <div className="deskcol deskcard">
        {side === 'front' && (
          <>
            <div ref={modes} className="seg" role="group" aria-label="꾸미기 방식">
              {MODES.map((m) => (
                <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => showMode(m.id)}>
                  {m.label}
                </button>
              ))}
            </div>

            {mode === 'template' && (
              <div className="tpls">
                {CARD_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="tpl"
                    aria-pressed={shownTemplate === t.id}
                    disabled={busy}
                    onClick={() => edit({ template: t.id, base: 'template' })}
                  >
                    <span style={{ width: '100%', borderRadius: 8, overflow: 'hidden', display: 'block' }}>
                      <Art html={templateArt(t.id, t.accent)} viewBox="0 20 120 100" />
                    </span>
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {mode === 'draw' && (
              <div className="drawbar">
                <div className="row between">
                  <div className="seg tools" role="group" aria-label="도구">
                    {TOOLS.map((t) => (
                      <button key={t.id} type="button" aria-pressed={pen.tool === t.id} onClick={() => setPen({ ...pen, tool: t.id })}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button type="button" className="iconbtn" aria-label="되돌리기" disabled={busy || !history.done.length} onClick={() => editHistory(undo)}>
                      <Stroked d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
                    </button>
                    <button type="button" className="iconbtn" aria-label="다시 하기" disabled={busy || !history.undone.length} onClick={() => editHistory(redo)}>
                      <Stroked d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
                    </button>
                  </div>
                </div>
                <PenColors
                  storageKey={PEN_COLORS_KEY}
                  defaults={PALETTE}
                  color={pen.color}
                  erasing={inkless}
                  disabled={busy}
                  onColor={(color) => setPen({ ...pen, color, tool: inkless ? 'crayon' : pen.tool })}
                />
                <div className="row between">
                  <div className="sizes" role="group" aria-label="굵기">
                    {PEN_SIZES.map((s) => (
                      <button key={s.size} type="button" aria-pressed={pen.size === s.size} aria-label={s.label} onClick={() => setPen({ ...pen, size: s.size })}>
                        <i style={{ width: s.dot, height: s.dot, background: inkless ? 'var(--ink-2)' : pen.color }} />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={busy || !strokes.length}
                    onClick={() => {
                      editHistory((h) => addStep(h, { clear: true }))
                      toast('모두 지웠어요. 되돌리기로 살릴 수 있어요')
                    }}
                  >
                    모두 지우기
                  </button>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <span className="muted small" style={{ flex: 'none' }}>
                    바탕
                  </span>
                  <div className="seg bases" role="group" aria-label="바탕">
                    {(card?.drawingPath ? [{ id: 'saved' as const, label: '지금 그림' }, ...DRAW_BASES] : DRAW_BASES).map((b) => (
                      <button key={b.id} type="button" aria-pressed={draft.base === b.id} disabled={busy} onClick={() => edit({ base: b.id })}>
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {mode === 'sticker' && (
              <>
                <div className="row between">
                  <span className="muted small">끌어서 옮기기 · ↻ 돌리기 · 길게 눌러 떼기</span>
                  <span className={`count tnum${draft.stickers.length >= STICKER_MAX ? ' over' : ''}`} style={{ flex: 'none' }}>
                    {draft.stickers.length} / {STICKER_MAX}
                  </span>
                </div>
                <div className="swatches">
                  {CARD_STICKERS.map((s) => (
                    <StickerPick
                      key={s.id}
                      art={<Art html={stickerArt(s.id)} />}
                      label={s.label}
                      disabled={busy}
                      onPick={() => stick(s.id)}
                      onDrop={(x, y) => dropSticker(s.id, x, y)}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {message && (
          <div className="notice warn" role="alert" id="card-error">
            <Icon name="info" />
            <span>{message}</span>
          </div>
        )}

        <button type="button" className="btn primary block" onClick={save} disabled={busy}>
          {submit.status === 'saving' ? '저장 중…' : card ? '수정하기' : '트리에 걸기'}
        </button>
        {remove}
      </div>

      {preview !== 'closed' && (
        <Modal aria-labelledby="preview-title" onClose={() => setPreview('closed')}>
          <h2 className="hand" id="preview-title">
            미리보기
          </h2>
          <div style={{ maxWidth: 220, margin: '0 auto' }}>
            <CardFace
              front={
                <div className="cardart">
                  {base}
                  <DrawCanvas steps={history.done} className="absolute inset-0 size-full" />
                  <StickerMarks stickers={draft.stickers} />
                </div>
              }
              letter={draft.letter}
              from={nickname}
              flipped={preview === 'back'}
              onFlip={() => setPreview(preview === 'back' ? 'front' : 'back')}
            />
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn sm" onClick={() => setPreview(preview === 'back' ? 'front' : 'back')}>
              {preview === 'back' ? '앞면 보기' : '뒷면 편지 보기'}
            </button>
          </div>
          <p className="muted small" style={{ textAlign: 'center' }}>
            탭해서 뒤집기
          </p>
          <form method="dialog">
            <button className="btn block">닫기</button>
          </form>
        </Modal>
      )}
    </div>
  )
}

// [카드 삭제] with its confirmation. Deleting stays possible after the deadline, so it also sits on the closed screen.
function DeleteCard({ cardId, place, disabled, onDeleting }: { cardId: string; place: CardPlace; disabled?: boolean; onDeleting?: (on: boolean) => void }) {
  const navigate = useNavigate()
  const [state, setState] = useState<'idle' | 'confirm' | 'deleting' | 'failed'>('idle')

  async function remove() {
    setState('deleting')
    onDeleting?.(true)
    try {
      await deleteCard(cardId)
      toast('카드를 삭제했어요')
      navigate(houseHref(place.groupId, place.houseId), { replace: true })
    } catch (e) {
      console.error('card delete failed', e)
      setState('failed')
      onDeleting?.(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn block"
        style={{ color: 'var(--holly)' }}
        onClick={() => setState('confirm')}
        disabled={disabled || state === 'deleting'}
      >
        {state === 'deleting' ? '삭제 중…' : '카드 삭제'}
      </button>
      {state === 'failed' && (
        <div className="notice warn" role="alert">
          <Icon name="info" />
          <span>{SAVE_FAILURE_MESSAGE.failed}</span>
        </div>
      )}
      {state === 'confirm' && (
        <Modal aria-labelledby="delete-title" onClose={() => setState((s) => (s === 'confirm' ? 'idle' : s))}>
          <h2 className="hand" id="delete-title">
            카드를 삭제할까요?
          </h2>
          <p className="muted">삭제하면 좋아요도 사라져요</p>
          <div className="row" style={{ marginTop: 14 }}>
            <form method="dialog" className="contents">
              <button className="btn block">취소</button>
            </form>
            <button
              type="button"
              className="btn primary block"
              style={{ background: 'var(--holly)', borderColor: 'var(--holly)', color: '#fff' }}
              onClick={remove}
            >
              삭제
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
