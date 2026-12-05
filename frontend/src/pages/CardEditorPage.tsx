import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { createCard, deleteCard, fetchCard, fetchMyCard, updateCard, type CardInput, type TreeCard } from '../features/tree/api'
import {
  CARD_TEMPLATES,
  cardTemplate,
  draftFrom,
  LETTER_MAX,
  LETTER_PROBLEM_MESSAGE,
  SAVE_FAILURE_MESSAGE,
  saveFailure,
  validateLetter,
  type LetterProblem,
  type SaveFailure,
} from '../features/tree/card'
import { CardPreview } from '../features/tree/CardPreview'
import {
  fetchNotifySettings,
  hasSentGift,
  notifyPromptTiming,
  useNotifySheet,
  type NotifyPrompt,
  type NotifySettings,
} from '../features/notify/notify'
import { countChars } from '../lib/text'
import { fetchAppConfig, phaseAt, type AppConfig } from '../lib/time'

type EditorLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'closed'; cardId?: string }
  | { status: 'redirect'; to: string }
  | { status: 'ready'; card: TreeCard | null; prompt: NotifyPrompt }

type Submit =
  | { status: 'idle' }
  | { status: 'invalid'; problem: LetterProblem }
  | { status: 'saving' }
  | { status: 'deleting' }
  | { status: 'failed'; reason: SaveFailure }

type Side = 'front' | 'back'

type CopyNote = 'copied' | 'copy_failed' | null

const promptFor = (settings: NotifySettings | null, config: AppConfig, hasSaved: boolean): NotifyPrompt =>
  settings &&
  notifyPromptTiming({ channel: settings.channel, beforeOpen: phaseAt(config, new Date()) !== 'opened', hasSaved })

// The notify prompt is extra: when what it needs fails to load, the editor opens without it.
const noPrompt = (e: unknown) => {
  console.error('notify prompt load failed', e)
  return null
}

async function loadEditor(id: string | undefined, userId: string): Promise<EditorLoad> {
  if (!id) {
    const [config, myCardId, settings, sentGift] = await Promise.all([
      fetchAppConfig(),
      fetchMyCard(userId),
      fetchNotifySettings(userId).catch(noPrompt),
      hasSentGift(userId).catch(noPrompt),
    ])
    if (myCardId) return { status: 'redirect', to: `/cards/${myCardId}/edit` }
    if (new Date() >= config.treeDeadlineAt) return { status: 'closed' }
    return { status: 'ready', card: null, prompt: sentGift === null ? null : promptFor(settings, config, sentGift) }
  }
  const [config, card, settings] = await Promise.all([
    fetchAppConfig(),
    fetchCard(id),
    fetchNotifySettings(userId).catch(noPrompt),
  ])
  if (card?.userId !== userId) return { status: 'redirect', to: `/cards/${id}` }
  // Past the deadline the card can't be edited, but the owner may still delete it.
  if (new Date() >= config.treeDeadlineAt) return { status: 'closed', cardId: card.id }
  return { status: 'ready', card, prompt: promptFor(settings, config, true) }
}

// The draft the editor passed along when 권한 허용 left for Kakao mid-save; the consent callback returns it here.
function carriedDraft(state: unknown): CardInput | null {
  const draft: unknown = typeof state === 'object' && state !== null && 'draft' in state ? state.draft : null
  return typeof draft === 'object' && draft !== null &&
    'template' in draft && typeof draft.template === 'string' &&
    'letter' in draft && typeof draft.letter === 'string'
    ? { template: draft.template, letter: draft.letter }
    : null
}

export function CardEditorPage() {
  const { id } = useParams()
  const { session } = useAuth()
  if (!session) return null
  // Remount on /cards/new -> /cards/:id/edit so no load or draft state carries over.
  return <CardEditor key={`${session.user.id}:${id ?? 'new'}`} id={id} userId={session.user.id} />
}

function CardEditor({ id, userId }: { id: string | undefined; userId: string }) {
  const location = useLocation()
  const [load, setLoad] = useState<EditorLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    loadEditor(id, userId).then(
      (next) => !stale && setLoad(next),
      (e) => {
        console.error('card editor load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [id, userId, attempt])

  switch (load.status) {
    case 'loading':
      return <p className="px-4 py-16 text-center text-muted">카드를 불러오는 중이에요</p>
    case 'error':
      return (
        <main className="flex flex-col items-center gap-3 px-4 py-16">
          <p>카드를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="rounded-lg border px-4 py-2"
          >
            다시 시도
          </button>
        </main>
      )
    case 'closed':
      return (
        <main className="flex flex-col items-center gap-4 px-4 py-16">
          <p>{SAVE_FAILURE_MESSAGE.closed}</p>
          <Link to="/" className="rounded-lg border px-4 py-2">
            홈으로
          </Link>
          {load.cardId && <ClosedDelete cardId={load.cardId} />}
        </main>
      )
    case 'redirect':
      // Keep a carried draft: /cards/new sends to the card another tab made, which then resumes the save.
      return <Navigate to={load.to} replace state={location.state} />
    case 'ready':
      return <CardForm card={load.card} userId={userId} prompt={load.prompt} />
  }
}

const submitMessage = (submit: Submit): string | null =>
  submit.status === 'invalid' ? LETTER_PROBLEM_MESSAGE[submit.problem]
  : submit.status === 'failed' ? SAVE_FAILURE_MESSAGE[submit.reason]
  : null

function CardForm({ card, userId, prompt }: { card: TreeCard | null; userId: string; prompt: NotifyPrompt }) {
  const navigate = useNavigate()
  const location = useLocation()
  const openNotifySheet = useNotifySheet()
  const [carried] = useState(() => carriedDraft(location.state))
  const [draft, setDraft] = useState<CardInput>(() => carried ?? draftFrom(card))
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })
  const [tab, setTab] = useState<Side>('front')
  const [flipped, setFlipped] = useState(false)
  const [copyNote, setCopyNote] = useState<CopyNote>(null)

  const busy = submit.status === 'saving' || submit.status === 'deleting'
  // When the deadline or an existing card rejects a save, the letter stays readable for copying but nothing can be sent.
  const kept = submit.status === 'failed' && (submit.reason === 'closed' || submit.reason === 'duplicate')
  const duplicate = submit.status === 'failed' && submit.reason === 'duplicate'
  const locked = busy || kept
  // An unknown stored id previews as the fallback, so mark that tile; the stored id is saved until another is picked.
  const shownTemplate = cardTemplate(draft.template).id

  function edit(next: Partial<CardInput>) {
    setDraft((d) => ({ ...d, ...next }))
    setSubmit({ status: 'idle' })
  }

  function showSide(side: Side) {
    setTab(side)
    setFlipped(side === 'back')
  }

  async function save() {
    const problem = validateLetter(draft.letter)
    if (problem) {
      setSubmit({ status: 'invalid', problem })
      showSide('back')
      return
    }
    if (prompt === 'before_save' && !(await openNotifySheet({ returnState: { draft } }))) return
    setSubmit({ status: 'saving' })
    try {
      let savedId = card?.id
      if (savedId) await updateCard(savedId, draft)
      else savedId = await createCard(draft)
      navigate(`/cards/${savedId}`, { replace: true })
      if (prompt === 'after_save') void openNotifySheet()
    } catch (e) {
      const reason = saveFailure(e)
      console.error('card save failed', e)
      // Every known rejection concerns the letter or keeps it for copying, so show it.
      if (reason !== 'failed') showSide('back')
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
    const myCardId = await fetchMyCard(userId).catch((e) => {
      console.error('my card lookup failed', e)
      return null
    })
    navigate(myCardId ? `/cards/${myCardId}` : '/')
  }

  async function remove() {
    if (!card || !confirmDelete()) return
    setSubmit({ status: 'deleting' })
    try {
      await deleteCard(card.id)
      navigate('/', { replace: true })
    } catch (e) {
      console.error('card delete failed', e)
      setSubmit({ status: 'failed', reason: saveFailure(e) })
    }
  }

  function copyLetter() {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(draft.letter))
      .then(
        () => setCopyNote('copied'),
        () => setCopyNote('copy_failed'),
      )
  }

  const message = submitMessage(submit)
  const length = countChars(draft.letter.trim())

  return (
    <main className="flex flex-col gap-4 px-4 pb-8">
      <CardPreview template={draft.template} letter={draft.letter} flipped={flipped} />

      <div role="tablist" className="grid grid-cols-2 rounded-lg border p-1">
        {(['front', 'back'] as const).map((side) => (
          <button
            key={side}
            type="button"
            role="tab"
            aria-selected={tab === side}
            onClick={() => showSide(side)}
            className={`rounded-md py-2 text-sm ${tab === side ? 'bg-accent text-accent-foreground' : ''}`}
          >
            {side === 'front' ? '앞면' : '뒷면(편지)'}
          </button>
        ))}
      </div>

      {tab === 'front' ? (
        <div role="tabpanel" aria-label="앞면" className="grid grid-cols-3 gap-2">
          {CARD_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={shownTemplate === t.id}
              disabled={locked}
              onClick={() => edit({ template: t.id })}
              className={`flex flex-col items-center gap-1 rounded-lg border py-3 text-sm disabled:opacity-50 ${
                shownTemplate === t.id ? 'border-primary bg-primary-soft' : ''
              }`}
            >
              {t.image ? (
                <img src={t.image} alt="" className="size-8 object-contain" />
              ) : (
                <span className="text-2xl" aria-hidden>
                  {t.emoji}
                </span>
              )}
              {t.label}
            </button>
          ))}
        </div>
      ) : (
        <div role="tabpanel" aria-label="뒷면(편지)" className="flex flex-col gap-1">
          {/* No maxLength: it counts UTF-16 units and would cut emoji letters short; validateLetter enforces 300 code points. */}
          <textarea
            value={draft.letter}
            onChange={(e) => edit({ letter: e.target.value })}
            readOnly={locked}
            rows={8}
            aria-label="편지"
            placeholder="트리에 걸 편지를 써 주세요"
            className="w-full resize-none rounded-lg border p-3 read-only:bg-field"
          />
          <p className={`text-right text-sm ${length > LETTER_MAX ? 'text-danger' : 'text-muted'}`}>
            {length}/{LETTER_MAX}
          </p>
        </div>
      )}

      {message && (
        <p role="alert" className="text-center text-sm text-danger">
          {message}
        </p>
      )}

      {kept && (
        <div className="flex flex-col items-center gap-1">
          <div className="flex gap-2">
            <button type="button" onClick={copyLetter} className="rounded-lg border px-4 py-2">
              편지 복사
            </button>
            {duplicate && (
              <button type="button" onClick={goToMyCard} className="rounded-lg border px-4 py-2">
                내 카드 보기
              </button>
            )}
          </div>
          {copyNote && (
            <p role="status" className="text-sm text-subtle">
              {copyNote === 'copied' ? '편지를 복사했어요' : '복사하지 못했어요. 편지를 길게 눌러 직접 복사해 주세요'}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => setFlipped((f) => !f)} className="rounded-lg border px-4 py-3">
          미리보기
        </button>
        <button
          type="button"
          onClick={save}
          disabled={locked}
          className="flex-1 btn-primary"
        >
          {submit.status === 'saving' ? '저장 중…' : card ? '수정하기' : '트리에 걸기'}
        </button>
      </div>

      {card && (
        <button type="button" onClick={remove} disabled={busy} className="mt-4 py-2 text-sm text-muted underline disabled:opacity-50">
          {submit.status === 'deleting' ? '삭제 중…' : '카드 삭제'}
        </button>
      )}
    </main>
  )
}

const confirmDelete = () => window.confirm('삭제하면 좋아요도 사라져요')

function ClosedDelete({ cardId }: { cardId: string }) {
  const navigate = useNavigate()
  const [state, setState] = useState<'idle' | 'deleting' | 'failed'>('idle')

  async function remove() {
    if (!confirmDelete()) return
    setState('deleting')
    try {
      await deleteCard(cardId)
      navigate('/', { replace: true })
    } catch (e) {
      console.error('card delete failed', e)
      setState('failed')
    }
  }

  return (
    <>
      <button type="button" onClick={remove} disabled={state === 'deleting'} className="py-2 text-sm text-muted underline disabled:opacity-50">
        카드 삭제
      </button>
      {state === 'failed' && (
        <p role="alert" className="text-sm text-danger">
          {SAVE_FAILURE_MESSAGE.failed}
        </p>
      )}
    </>
  )
}

