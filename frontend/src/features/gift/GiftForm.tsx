import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { FEATURES } from '../../config'
import { countChars } from '../../lib/text'
import type { BoxLook, Member } from '../group/home'
import { useNotifySheet, type NotifyPrompt } from '../notify/notify'
import { CopyLetter } from '../tree/CopyLetter'
import { deleteGift, giftFaceUrl, placeGift, updateGift, uploadGiftDrawing } from './api'
import { forgetDrawing } from './drawings'
import {
  applyUploads,
  DRAFT_PROBLEM_MESSAGE,
  draftArt,
  draftPhotos,
  draftProblem,
  drawingsOf,
  forgetEntryDraft,
  GIFT_FAILURE,
  GIFT_LETTER_MAX,
  giftFailure,
  loadEntryDraft,
  startUploads,
  storeEntryDraft,
  toGiftBoxInput,
  youtubeThumbnail,
  type GiftBoxInput,
  type GiftDraft,
  type GiftFailure,
  type GiftKind,
} from './gift'
import { BoxStage } from './GiftBox3D'
import { PhotoTile } from './PhotoTile'
import { FaceStep } from './steps/FaceStep'
import { FillStep } from './steps/FillStep'
import { LidStep } from './steps/LidStep'
import { PlaceStep } from './steps/PlaceStep'
import { SizeStep } from './steps/SizeStep'
import { TemplateStep } from './steps/TemplateStep'
import { canEnter, enterStep, FIRST_STEP, LAST_STEP, stepAfter, stepBefore, stepIndex, STEPS, stepProblem, type StepId } from './wizard'

// new and edit save through BE-07's RPCs and return to the group. entry is the all-manito box made before
// create_group or join_group: submit runs that call with the box and moves on, and throws to keep the user here.
// The entry box is kept in the browser under draftKey until it goes through or the deadline refuses it (F8-10);
// the caller asks for the notify channel once its own screens are done. neighbors are the boxes already standing
// on the recipient's floor, for the last step.
// ponytail: the caller shows entry mode as a step in its own state, so the browser back button leaves that page
// instead of returning to its form; push a history entry for the step if testers trip on it.
export type EditorMode =
  | {
      kind: 'new'
      groupId: string
      groupName: string
      recipient: Member | null
      hasManito: boolean
      prompt: NotifyPrompt
      neighbors: readonly BoxLook[]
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
      neighbors: readonly BoxLook[]
    }
  | { kind: 'entry'; draftKey: string; deadlineMessage: string; submit(box: GiftBoxInput): Promise<void>; cancel(): void }

// What the notify sheet hands back through router state after a trip to Kakao's consent screen.
export type CarriedGift = { kind: GiftKind; box: GiftBoxInput }

type Submit = { status: 'idle' } | { status: 'saving' } | { status: 'failed'; reason: GiftFailure }

const MANITO_LABEL = '🎁 마니또로 보내기 — 마감 후 그룹 안 한 명에게 가요'

const NEXT_LABEL: Partial<Record<StepId, string>> = { fill: '완료하고 뚜껑 닫기', lid: '트리 옆에 두러 가기' }

// Local previews (photos, drawings) are blob URLs that need releasing; stored ones are signed or public URLs.
function releasePreviews(draft: GiftDraft) {
  for (const p of draftPhotos(draft)) if (p.preview?.startsWith('blob:')) URL.revokeObjectURL(p.preview)
  for (const { slot } of drawingsOf(draft)) forgetDrawing(slot)
}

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
  const navigate = useNavigate()
  const location = useLocation()
  const openNotifySheet = useNotifySheet()
  const userId = useAuth().session?.user.id ?? ''
  const [draft, setDraft] = useState(() => (mode.kind === 'entry' && loadEntryDraft(mode.draftKey, giftFaceUrl)) || initial)
  const [kind, setKind] = useState(initialKind)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })
  // The save was started on the last step, so a box that comes back from Kakao's consent screen lands there.
  const [step, setStep] = useState<StepId>(resume ? LAST_STEP : FIRST_STEP)
  const [rotY, setRotY] = useState(-32)
  const latest = useRef(draft)
  useEffect(() => {
    latest.current = draft
  })
  useEffect(() => () => releasePreviews(latest.current), [])
  const draftKey = mode.kind === 'entry' ? mode.draftKey : null
  useEffect(() => {
    if (draftKey) storeEntryDraft(draftKey, draft)
  }, [draftKey, draft])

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

  const busy = submit.status === 'saving'
  // A rejection that a retry cannot fix keeps the letter readable for copying but sends nothing more.
  const kept = submit.status === 'failed' && GIFT_FAILURE[submit.reason].settled
  const locked = readOnly || busy || kept
  const problem = draftProblem(draft)
  const manitoTaken = mode.kind === 'new' && kind === 'manito' && mode.hasManito
  const allowPhotos = FEATURES.photo && mode.kind !== 'entry'
  const recipient = mode.kind === 'entry' ? null : mode.recipient
  const groupHome = mode.kind === 'entry' ? '' : `/groups/${mode.groupId}`
  const sentTo = mode.kind === 'edit' ? mode.giftKind : kind
  const done = recipient && sentTo === 'designated' ? `${groupHome}/members/${recipient.userId}` : groupHome
  // A manito box has no house to stand in yet, so its floor is empty.
  const floorOwner = mode.kind !== 'entry' && sentTo === 'designated' ? recipient : null

  function edit(next: Partial<GiftDraft>) {
    setDraft((d) => ({ ...d, ...next }))
    setSubmit({ status: 'idle' })
  }

  // Sends every drawing not yet stored, a failed one again, and resolves to the draft with their paths, or null if
  // any would not go. A drawing is marked uploading at once so the screen shows it, and so a second call skips it.
  // withLetter false keeps the letter's drawing back until the save.
  async function uploadDrawings(current: GiftDraft, withLetter = true): Promise<GiftDraft | null> {
    const { todo } = startUploads(current, withLetter)
    if (todo.length === 0) return current
    setDraft((d) => startUploads(d, withLetter).draft)
    const results = await Promise.all(
      todo.map(async ({ id, slot }) => {
        try {
          return { id, slot, path: await uploadGiftDrawing(userId, id, slot.blob) }
        } catch (e) {
          console.error('gift drawing upload failed', e)
          return { id, slot, path: null }
        }
      }),
    )
    setDraft((d) => applyUploads(d, results))
    return results.every((r) => r.path) ? applyUploads(startUploads(current, withLetter).draft, results) : null
  }

  function go(next: StepId) {
    if (next === step || !canEnter(next, draft)) return
    setStep(next)
    setDraft((d) => enterStep(next, d))
    setSubmit({ status: 'idle' })
    // Face drawings go up when their step is left, so a failure shows before the last button is pressed.
    void uploadDrawings(draft, false)
  }

  async function save() {
    if (locked || problem || manitoTaken) return
    setSubmit({ status: 'saving' })
    const ready = await uploadDrawings(draft)
    if (!ready) {
      setSubmit({ status: 'failed', reason: 'drawing_failed' })
      return
    }
    const box = toGiftBoxInput(ready)
    if (mode.kind !== 'entry' && mode.prompt === 'before_save') {
      const carried: CarriedGift = { kind, box }
      if (!(await openNotifySheet({ returnState: { gift: carried } }))) {
        setSubmit({ status: 'idle' })
        return
      }
    }
    try {
      if (mode.kind === 'entry') {
        await mode.submit(box)
        forgetEntryDraft(mode.draftKey)
        return
      }
      if (mode.kind === 'new') await placeGift(mode.groupId, kind, recipient?.userId ?? null, box)
      else await updateGift(mode.boxId, box)
      navigate(done, { replace: true })
    } catch (e) {
      console.error('gift save failed', e)
      const reason = giftFailure(e)
      // F5-03, F6-05: the deadline drops the stored entry box; a full group keeps it.
      if (mode.kind === 'entry' && reason === 'deadline_passed') forgetEntryDraft(mode.draftKey)
      setSubmit({ status: 'failed', reason })
      return
    }
    if (mode.prompt === 'after_save') void openNotifySheet()
  }

  async function remove() {
    if (mode.kind !== 'edit' || !window.confirm('이 선물을 삭제할까요?')) return
    setSubmit({ status: 'saving' })
    try {
      await deleteGift(mode.boxId)
      navigate(done, { replace: true })
    } catch (e) {
      console.error('gift delete failed', e)
      setSubmit({ status: 'failed', reason: giftFailure(e) })
    }
  }

  const failure =
    submit.status !== 'failed' ? null
    : mode.kind === 'entry' && submit.reason === 'deadline_passed' ? mode.deadlineMessage
    : GIFT_FAILURE[submit.reason].message
  const stepProps = { draft, edit, rotY, onRotate: setRotY }
  const gate = stepProblem(step, draft) ?? (step === LAST_STEP ? problem : null)

  return (
    <main className="flex flex-col gap-5 px-4 pb-8">
      {mode.kind === 'entry' ? (
        <p className="rounded-lg bg-notice p-3 text-sm">이 선물은 그룹 안 누군가에게 랜덤으로 가요. 다 만들면 그룹에 들어가요</p>
      ) : (
        <Link to={done} className="self-start text-sm text-subtle">
          ‹ {recipient && sentTo === 'designated' ? `${recipient.nickname}님의 집` : mode.groupName}
        </Link>
      )}

      <h1 className="text-xl font-bold">선물상자 꾸미기</h1>

      {readOnly || kept ? (
        <Frozen draft={draft} rotY={rotY} onRotate={setRotY} readOnly={readOnly}>
          {kept && failure && (
            <p role="alert" className="text-center text-sm text-danger">
              {failure}
            </p>
          )}
          {kept && <CopyLetter letter={draft.letter} />}
        </Frozen>
      ) : (
        <>
          {(step === 'template' || step === 'place') && (
            <>
              {mode.kind === 'new' && recipient && (
                <fieldset className="flex flex-col gap-2" disabled={busy}>
                  <legend className="mb-1 font-semibold">받는 사람</legend>
                  {(['designated', 'manito'] as const).map((k) => (
                    <label key={k} className="flex items-center gap-2 rounded-lg border px-3 py-3">
                      <input
                        type="radio"
                        name="gift-kind"
                        checked={kind === k}
                        onChange={() => {
                          setKind(k)
                          setSubmit({ status: 'idle' })
                        }}
                        className="accent-primary"
                      />
                      {k === 'designated' ? `${recipient.nickname}님에게` : MANITO_LABEL}
                    </label>
                  ))}
                </fieldset>
              )}
              {mode.kind === 'new' && !recipient && <p className="font-semibold">{MANITO_LABEL}</p>}
              {mode.kind === 'edit' && (
                <p className="font-semibold">
                  {mode.giftKind === 'manito' ? '🎁 마니또 선물' : `${recipient?.nickname ?? '알 수 없는 멤버'}님에게`}
                </p>
              )}
              {manitoTaken && (
                <p role="alert" className="text-sm text-danger">
                  이미 마니또 선물을 놓았어요
                </p>
              )}
            </>
          )}

          <StepNav step={step} draft={draft} onGo={go} />
          <h2 className="text-lg font-bold">{STEPS[stepIndex(step)].title}</h2>

          {/* Nothing in the steps can be touched while the box is being saved. */}
          <div inert={busy} className="flex flex-col gap-4">
            {step === 'template' && <TemplateStep {...stepProps} />}
            {step === 'size' && <SizeStep {...stepProps} />}
            {step === 'faces' && <FaceStep {...stepProps} retry={() => void uploadDrawings(draft, false)} />}
            {step === 'fill' && <FillStep draft={draft} edit={edit} userId={userId} allowPhotos={allowPhotos} />}
            {step === 'lid' && <LidStep {...stepProps} />}
            {step === 'place' && <PlaceStep {...stepProps} owner={floorOwner?.nickname ?? null} neighbors={floorOwner && mode.kind !== 'entry' ? mode.neighbors : []} />}
          </div>

          {step === 'fill' && <p className="text-center text-xs text-faint">결제 기능은 없어요 · 기프티콘은 사진으로만 전할 수 있어요</p>}

          {failure && (
            <p role="alert" className="text-center text-sm text-danger">
              {failure}
            </p>
          )}
          {!failure && gate && <p className="text-center text-sm text-muted">{DRAFT_PROBLEM_MESSAGE[gate]}</p>}
          <div className="flex gap-2">
            {mode.kind === 'entry' && (
              <button type="button" onClick={mode.cancel} disabled={busy} className="rounded-lg border px-4 py-3 disabled:opacity-50">
                취소
              </button>
            )}
            {step !== FIRST_STEP && (
              <button type="button" onClick={() => go(stepBefore(step))} disabled={busy} className="rounded-lg border px-4 py-3 disabled:opacity-50">
                이전
              </button>
            )}
            {step === LAST_STEP ? (
              <button type="button" onClick={save} disabled={locked || !!problem || manitoTaken} className="flex-1 btn-primary">
                {busy ? '저장 중…' : mode.kind === 'entry' ? '이 선물로 참여하기' : mode.kind === 'edit' ? '수정하기' : '보내기'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => go(stepAfter(step, draft))}
                disabled={busy || !!stepProblem(step, draft)}
                className="flex-1 btn-primary"
              >
                {NEXT_LABEL[step] ?? '다음'}
              </button>
            )}
          </div>
          {mode.kind === 'edit' && mode.deletable && (
            <button type="button" onClick={remove} disabled={busy} className="py-2 text-sm text-muted underline disabled:opacity-50">
              삭제
            </button>
          )}
        </>
      )}
    </main>
  )
}

// The six steps as numbers. A step the box is not ready for yet cannot be entered.
function StepNav({ step, draft, onGo }: { step: StepId; draft: GiftDraft; onGo(step: StepId): void }) {
  return (
    <nav aria-label="만드는 순서">
      <ol className="flex justify-between">
        {STEPS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              aria-current={s.id === step ? 'step' : undefined}
              aria-label={`${i + 1}단계 ${s.label}`}
              disabled={!canEnter(s.id, draft)}
              onClick={() => onGo(s.id)}
              className={`size-9 rounded-full text-sm font-semibold disabled:opacity-40 ${
                s.id === step ? 'bg-accent text-accent-foreground' : 'border bg-surface'
              }`}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

// The box as it stands, for when it can no longer be changed: after the deadline, or when a save was refused for
// good. The letter stays on screen in full so it can be copied.
function Frozen({
  draft,
  rotY,
  onRotate,
  readOnly,
  children,
}: {
  draft: GiftDraft
  rotY: number
  onRotate(next: (rotY: number) => number): void
  readOnly: boolean
  children: ReactNode
}) {
  const letterLength = countChars(draft.letter.trim())
  return (
    <>
      <BoxStage art={draftArt(draft)} rotY={rotY} onRotate={onRotate} />
      {draft.letter && (
        <div className="flex flex-col gap-1">
          <textarea value={draft.letter} readOnly rows={8} aria-label="편지" className="w-full resize-none rounded-lg border bg-field p-3" />
          <p className={`text-right text-sm ${letterLength > GIFT_LETTER_MAX ? 'text-danger' : 'text-muted'}`}>
            {letterLength}/{GIFT_LETTER_MAX}
          </p>
        </div>
      )}
      {draftPhotos(draft).length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {draftPhotos(draft).map((p) => (
            <PhotoTile key={p.key} photo={p} locked onRetry={() => {}} onRemove={() => {}} />
          ))}
        </div>
      )}
      {draft.music && (
        <div className="flex items-center gap-3 rounded-lg border p-2">
          <img src={youtubeThumbnail(draft.music.videoId)} alt="" className="aspect-video w-28 shrink-0 rounded object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{draft.music.meta?.title ?? '넣어 둔 노래'}</p>
            {draft.music.meta && <p className="truncate text-sm text-subtle">{draft.music.meta.author}</p>}
          </div>
        </div>
      )}
      {children}
      {readOnly && <p className="text-center font-semibold">마감돼서 더 고칠 수 없어요</p>}
    </>
  )
}
