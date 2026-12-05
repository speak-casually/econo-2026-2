import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth'
import { FEATURES } from '../../config'
import { resizeImage } from '../../lib/image'
import { countChars } from '../../lib/text'
import type { Member } from '../group/home'
import { useNotifySheet, type NotifyPrompt } from '../notify/notify'
import { CopyLetter } from '../tree/CopyLetter'
import { deleteGift, lookupYoutube, placeGift, updateGift, uploadGiftPhoto } from './api'
import {
  addSticker,
  DRAFT_PROBLEM_MESSAGE,
  draftPhotos,
  draftProblem,
  forgetEntryDraft,
  GIFT_FAILURE,
  GIFT_LETTER_MAX,
  GIFT_LOOK,
  GIFT_PHOTO_EDGE,
  GIFT_PHOTO_MAX,
  GIFT_STICKER_MAX,
  giftFailure,
  loadEntryDraft,
  storeEntryDraft,
  toGiftBoxInput,
  YOUTUBE_FAILURE_MESSAGE,
  youtubeThumbnail,
  type GiftBoxInput,
  type GiftColor,
  type GiftDraft,
  type GiftFailure,
  type GiftKind,
  type GiftPhoto,
  type YoutubeFailure,
} from './gift'
import { slotFor } from './layout'
import { GiftBoxArt } from './GiftBoxArt'

// new and edit save through BE-07's RPCs and return to the group. entry is the all-manito box made before
// create_group or join_group: submit runs that call with the box and moves on, and throws to keep the user here.
// The entry box is kept in the browser under draftKey until it goes through or the deadline refuses it (F8-10);
// the caller asks for the notify channel once its own screens are done.
// ponytail: the caller shows entry mode as a step in its own state, so the browser back button leaves that page
// instead of returning to its form; push a history entry for the step if testers trip on it.
export type EditorMode =
  | { kind: 'new'; groupId: string; groupName: string; recipient: Member | null; hasManito: boolean; prompt: NotifyPrompt }
  | {
      kind: 'edit'
      groupId: string
      groupName: string
      boxId: string
      giftKind: GiftKind
      recipient: Member | null
      deletable: boolean
      prompt: NotifyPrompt
    }
  | { kind: 'entry'; draftKey: string; deadlineMessage: string; submit(box: GiftBoxInput): Promise<void>; cancel(): void }

// What the notify sheet hands back through router state after a trip to Kakao's consent screen.
export type CarriedGift = { kind: GiftKind; box: GiftBoxInput }

type Submit = { status: 'idle' } | { status: 'saving' } | { status: 'failed'; reason: GiftFailure }

type Lookup = { status: 'idle' } | { status: 'checking' } | { status: 'failed'; reason: YoutubeFailure }

type Tab = 'letter' | 'photo' | 'music'

const TAB_LABEL: Record<Tab, string> = { letter: '편지', photo: '사진', music: '음반' }

type PhotoNote = 'over_limit' | 'unreadable' | null

// Picked photos preview from blob URLs; stored ones from signed URLs, which need no revoking.
const revokePreview = (p: GiftPhoto) => {
  if (p.preview?.startsWith('blob:')) URL.revokeObjectURL(p.preview)
}

// ponytail: until the wizard replaces this form, every photo is a plain one of its own.
const asGroups = (photos: GiftPhoto[]): GiftDraft['photoGroups'] =>
  photos.map((p, i) => ({ key: p.key, frame: 'plain', photos: [p], at: slotFor(i + 1) }))

const MANITO_LABEL = '🎁 마니또로 보내기 — 마감 후 그룹 안 한 명에게 가요'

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
  const [draft, setDraft] = useState(() => (mode.kind === 'entry' && loadEntryDraft(mode.draftKey)) || initial)
  const [kind, setKind] = useState(initialKind)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })
  const [tab, setTab] = useState<Tab>('letter')
  const [photoNote, setPhotoNote] = useState<PhotoNote>(null)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' })
  // Slots held by picks still resizing, so a second pick cannot read a stale count and go past the limit.
  const resizing = useRef(0)
  const photos = useRef(draftPhotos(draft))
  useEffect(() => {
    photos.current = draftPhotos(draft)
  })
  useEffect(() => () => photos.current.forEach(revokePreview), [])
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
  const tabs: Tab[] = [
    'letter',
    ...(FEATURES.photo && mode.kind !== 'entry' ? (['photo'] as const) : []),
    ...(FEATURES.music ? (['music'] as const) : []),
  ]
  const recipient = mode.kind === 'entry' ? null : mode.recipient
  const groupHome = mode.kind === 'entry' ? '' : `/groups/${mode.groupId}`
  const sentTo = mode.kind === 'edit' ? mode.giftKind : kind
  const done = recipient && sentTo === 'designated' ? `${groupHome}/members/${recipient.userId}` : groupHome

  function edit(next: Partial<GiftDraft>) {
    setDraft((d) => ({ ...d, ...next }))
    setSubmit({ status: 'idle' })
  }

  // Applies to a photo still in flight; a photo removed meanwhile stays removed.
  const setPhoto = (key: string, next: (preview: string) => GiftPhoto) =>
    setDraft((d) => ({
      ...d,
      photoGroups: asGroups(draftPhotos(d).map((p) => (p.key === key && p.status !== 'ready' ? next(p.preview) : p))),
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
    const room = Math.max(0, GIFT_PHOTO_MAX - draftPhotos(draft).length - resizing.current)
    setPhotoNote(files.length > room ? 'over_limit' : null)
    setSubmit({ status: 'idle' })
    const taken = files.slice(0, room)
    resizing.current += taken.length
    await Promise.all(
      taken.map(async (file) => {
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
        setDraft((d) => ({
          ...d,
          photoGroups: asGroups([...draftPhotos(d), { key, status: 'uploading', preview: URL.createObjectURL(jpeg) }]),
        }))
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
    } else {
      setLookup({ status: 'failed', reason: result.failure })
    }
  }

  async function save() {
    if (locked || problem || manitoTaken) return
    const box = toGiftBoxInput(draft)
    if (mode.kind !== 'entry' && mode.prompt === 'before_save') {
      const carried: CarriedGift = { kind, box }
      if (!(await openNotifySheet({ returnState: { gift: carried } }))) return
    }
    setSubmit({ status: 'saving' })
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
      if (GIFT_FAILURE[reason].settled) setTab('letter')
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

  const letterLength = countChars(draft.letter.trim())
  const failure =
    submit.status !== 'failed' ? null
    : mode.kind === 'entry' && submit.reason === 'deadline_passed' ? mode.deadlineMessage
    : GIFT_FAILURE[submit.reason].message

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

      {mode.kind === 'new' && recipient && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">받는 사람</legend>
          {(['designated', 'manito'] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 rounded-lg border px-3 py-3">
              <input
                type="radio"
                name="gift-kind"
                checked={kind === k}
                disabled={locked}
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

      <div className="mx-auto w-1/2" role={locked ? 'img' : undefined} aria-label={locked ? '꾸민 선물 상자' : undefined}>
        <GiftBoxArt
          boxColor={draft.boxColor}
          ribbonColor={draft.ribbonColor}
          stickers={draft.stickers}
          onRemoveSticker={locked ? undefined : (i) => edit({ stickers: draft.stickers.filter((_, j) => j !== i) })}
        />
      </div>

      <ColorPicker
        legend="상자 색"
        colors={GIFT_LOOK.box}
        value={draft.boxColor}
        disabled={locked}
        onPick={(boxColor) => edit({ boxColor })}
      />
      <ColorPicker
        legend="리본 색"
        colors={GIFT_LOOK.ribbon}
        value={draft.ribbonColor}
        disabled={locked}
        onPick={(ribbonColor) => edit({ ribbonColor })}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">
          스티커 <span className="text-sm font-normal text-muted">{draft.stickers.length}/{GIFT_STICKER_MAX}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {GIFT_LOOK.stickers.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label={`${s.emoji} 스티커 붙이기`}
              disabled={locked || draft.stickers.length >= GIFT_STICKER_MAX}
              onClick={() => edit({ stickers: addSticker(draft.stickers, s.id) })}
              className="size-11 rounded-lg border text-xl disabled:opacity-50"
            >
              {s.emoji}
            </button>
          ))}
        </div>
        {!locked && draft.stickers.length > 0 && <p className="text-xs text-muted">상자 위 스티커를 누르면 떼어져요</p>}
      </fieldset>

      {tabs.length > 1 && (
        <div role="tablist" className={`grid rounded-lg border p-1 ${tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-md py-2 text-sm ${tab === t ? 'bg-accent text-accent-foreground' : ''}`}
            >
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>
      )}

      {tab === 'letter' && (
        <div role="tabpanel" aria-label="편지" className="flex flex-col gap-1">
          {/* No maxLength: it counts UTF-16 units and would cut emoji letters short; validateGift counts code points. */}
          <textarea
            value={draft.letter}
            onChange={(e) => edit({ letter: e.target.value })}
            readOnly={locked}
            rows={10}
            aria-label="편지"
            placeholder="선물에 넣을 편지를 써 주세요"
            className="w-full resize-none rounded-lg border p-3 read-only:bg-field"
          />
          <p className={`text-right text-sm ${letterLength > GIFT_LETTER_MAX ? 'text-danger' : 'text-muted'}`}>
            {letterLength}/{GIFT_LETTER_MAX}
          </p>
        </div>
      )}

      {tab === 'photo' && (
        <div role="tabpanel" aria-label="사진" className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            {draftPhotos(draft).map((p) => (
              <PhotoTile
                key={p.key}
                photo={p}
                locked={locked}
                onRetry={retryPhoto}
                onRemove={() => {
                  revokePreview(p)
                  edit({ photoGroups: asGroups(draftPhotos(draft).filter((q) => q.key !== p.key)) })
                }}
              />
            ))}
            {!locked && draftPhotos(draft).length < GIFT_PHOTO_MAX && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border text-sm text-subtle">
                <span aria-hidden className="text-2xl">
                  ＋
                </span>
                사진 추가
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={pickPhotos}
                  className="sr-only"
                />
              </label>
            )}
          </div>
          <p className="text-right text-sm text-muted">
            {draftPhotos(draft).length}/{GIFT_PHOTO_MAX}
          </p>
          {photoNote && (
            <p role="status" className="text-sm text-danger">
              {photoNote === 'over_limit' ? DRAFT_PROBLEM_MESSAGE.too_many_photos : '사진을 불러오지 못했어요'}
            </p>
          )}
        </div>
      )}

      {tab === 'music' && (
        <div role="tabpanel" aria-label="음반" className="flex flex-col gap-2">
          {draft.music ? (
            <div className="flex items-center gap-3 rounded-lg border p-2">
              <img src={youtubeThumbnail(draft.music.videoId)} alt="" className="aspect-video w-28 shrink-0 rounded object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{draft.music.meta?.title ?? '넣어 둔 노래'}</p>
                {draft.music.meta && <p className="truncate text-sm text-subtle">{draft.music.meta.author}</p>}
              </div>
              {!locked && (
                <button type="button" onClick={() => edit({ music: null })} className="shrink-0 rounded-lg border px-3 py-1.5 text-sm">
                  빼기
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void checkYoutube()
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                inputMode="url"
                value={youtubeUrl}
                onChange={(e) => {
                  setYoutubeUrl(e.target.value)
                  setLookup({ status: 'idle' })
                }}
                readOnly={locked}
                aria-label="YouTube 링크"
                placeholder="YouTube 링크 붙여넣기"
                className="min-w-0 flex-1 rounded-lg border px-3 py-2 read-only:bg-field"
              />
              <button
                type="submit"
                disabled={locked || lookup.status === 'checking' || !youtubeUrl.trim()}
                className="shrink-0 rounded-lg border px-4 py-2 disabled:opacity-50"
              >
                {lookup.status === 'checking' ? '확인 중…' : '확인'}
              </button>
            </form>
          )}
          {lookup.status === 'failed' && (
            <p role="alert" className="text-sm text-danger">
              {YOUTUBE_FAILURE_MESSAGE[lookup.reason]}
            </p>
          )}
        </div>
      )}

      <p className="text-center text-xs text-faint">결제 기능은 없어요 · 기프티콘은 사진으로만 전할 수 있어요</p>

      {readOnly ? (
        <p className="text-center font-semibold">마감돼서 더 고칠 수 없어요</p>
      ) : (
        <>
          {failure && (
            <p role="alert" className="text-center text-sm text-danger">
              {failure}
            </p>
          )}
          {!failure && problem && <p className="text-center text-sm text-muted">{DRAFT_PROBLEM_MESSAGE[problem]}</p>}
          {kept && <CopyLetter letter={draft.letter} />}
          <div className="flex gap-2">
            {mode.kind === 'entry' && (
              <button type="button" onClick={mode.cancel} disabled={busy} className="rounded-lg border px-4 py-3 disabled:opacity-50">
                취소
              </button>
            )}
            <button type="button" onClick={save} disabled={locked || !!problem || manitoTaken} className="flex-1 btn-primary">
              {busy ? '저장 중…' : mode.kind === 'entry' ? '이 선물로 참여하기' : mode.kind === 'edit' ? '수정하기' : '보내기'}
            </button>
          </div>
          {mode.kind === 'edit' && mode.deletable && (
            <button type="button" onClick={remove} disabled={busy || kept} className="py-2 text-sm text-muted underline disabled:opacity-50">
              삭제
            </button>
          )}
        </>
      )}
    </main>
  )
}

function ColorPicker({
  legend,
  colors,
  value,
  disabled,
  onPick,
}: {
  legend: string
  colors: readonly GiftColor[]
  value: string
  disabled: boolean
  onPick(id: string): void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-3">
        {colors.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-label={c.label}
            aria-pressed={value === c.id}
            disabled={disabled}
            onClick={() => onPick(c.id)}
            className={`size-11 rounded-full border-2 disabled:opacity-50 ${c.swatch} ${
              value === c.id ? 'border-primary ring-2 ring-primary-line' : 'border-line'
            }`}
          />
        ))}
      </div>
    </fieldset>
  )
}

function PhotoTile({
  photo,
  locked,
  onRetry,
  onRemove,
}: {
  photo: GiftPhoto
  locked: boolean
  onRetry(photo: Extract<GiftPhoto, { status: 'failed' }>): void
  onRemove(): void
}) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-lg bg-field">
      {photo.preview ? (
        <img src={photo.preview} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-sm text-muted">사진</span>
      )}
      {photo.status === 'uploading' && (
        <span role="status" className="absolute inset-0 flex items-center justify-center bg-backdrop text-sm text-primary-foreground">
          올리는 중
        </span>
      )}
      {photo.status === 'failed' && !locked && (
        <button
          type="button"
          onClick={() => onRetry(photo)}
          className="absolute inset-0 flex items-center justify-center bg-backdrop text-sm text-primary-foreground"
        >
          다시 올리기
        </button>
      )}
      {!locked && (
        <button
          type="button"
          aria-label="사진 지우기"
          onClick={onRemove}
          className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-surface text-sm shadow"
        >
          ✕
        </button>
      )}
    </div>
  )
}
