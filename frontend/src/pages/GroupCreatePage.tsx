import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/auth'
import {
  CREATE_FAILURE_MESSAGE,
  createFailure,
  createGroup,
  GROUP_MEMBER_MAX,
  GROUP_NAME_MAX,
  validateGroupName,
  type CreatedGroup,
  type CreateFailure,
} from '../features/group/group'
import { emptyDraft, entryDraftKey } from '../features/gift/gift'
import { GiftForm } from '../features/gift/GiftForm'
import { InviteSheet } from '../features/group/InviteSheet'
import { useNotifySheet } from '../features/notify/notify'
import { countChars } from '../lib/text'
import { raisedMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { fetchAppConfig, formatKst, phaseAt } from '../lib/time'

type Load = { status: 'loading' | 'error' | 'closed' } | { status: 'open'; openAt: Date }

type Submit =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'failed'; reason: Exclude<CreateFailure, 'closed'> }
  | { status: 'created'; group: CreatedGroup; name: string; withBox: boolean }

export function GroupCreatePage() {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    fetchAppConfig().then(
      (config) =>
        !stale &&
        setLoad(phaseAt(config, new Date()) === 'gifting' ? { status: 'open', openAt: config.openAt } : { status: 'closed' }),
      (e) => {
        console.error('app config load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [attempt])

  switch (load.status) {
    case 'loading':
      return <p className="px-4 py-16 text-center text-muted">불러오는 중이에요</p>
    case 'error':
      return (
        <main className="flex flex-col items-center gap-3 px-4 py-16">
          <p>화면을 불러오지 못했어요</p>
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
          <p>그룹 만들기가 마감됐어요</p>
          <Link to="/" className="rounded-lg border px-4 py-2">
            홈으로
          </Link>
        </main>
      )
    case 'open':
      return <GroupForm openAt={load.openAt} onClosed={() => setLoad({ status: 'closed' })} />
  }
}

function GroupForm({ openAt, onClosed }: { openAt: Date; onClosed(): void }) {
  const userId = useAuth().session?.user.id ?? ''
  const navigate = useNavigate()
  const openNotifySheet = useNotifySheet()
  const [name, setName] = useState('')
  const [allManito, setAllManito] = useState(false)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })
  // An all-manito group is created together with the creator's manito box, made first in the editor's entry mode.
  const [boxStep, setBoxStep] = useState(false)

  const problem = validateGroupName(name)
  const busy = submit.status === 'saving' || submit.status === 'created'
  const ready = !problem && !busy
  const length = countChars(name.trim())

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    if (allManito) {
      setBoxStep(true)
      return
    }
    setSubmit({ status: 'saving' })
    try {
      const group = await createGroup(name, allManito)
      setSubmit({ status: 'created', group, name: name.trim(), withBox: false })
    } catch (err) {
      console.error('group create failed', err)
      // RequireProfile sends the dropped session to /login and back here.
      if (raisedMessage(err) === 'not_authenticated') return void supabase.auth.signOut({ scope: 'local' })
      const reason = createFailure(err)
      // The deadline will not move on a retry, so show the closed screen instead of a live 만들기.
      if (reason === 'closed') return onClosed()
      setSubmit({ status: 'failed', reason })
    }
  }

  if (boxStep)
    return (
      <GiftForm
        mode={{
          kind: 'entry',
          draftKey: entryDraftKey(userId, null),
          deadlineMessage: '그룹 만들기가 마감됐어요',
          cancel: () => setBoxStep(false),
          // Throws to keep the user on the box screen with the backend's message.
          submit: async (box) => {
            const group = await createGroup(name, true, box)
            setBoxStep(false)
            setSubmit({ status: 'created', group, name: name.trim(), withBox: true })
          },
        }}
        initial={emptyDraft()}
        initialKind="manito"
        readOnly={false}
      />
    )

  return (
    <main className="flex flex-col gap-6 px-4 pb-8">
      <div>
        <h1 className="text-2xl font-bold">비공개 그룹 만들기</h1>
        <p className="mt-2 text-subtle">초대받은 친구들끼리만 선물을 주고받아요</p>
      </div>

      <form onSubmit={create} className="flex flex-col gap-6">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">그룹 이름</span>
          {/* No maxLength: it counts UTF-16 units and would cut emoji names short; validateGroupName counts code points. */}
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setSubmit({ status: 'idle' })
            }}
            readOnly={busy}
            placeholder="우리 동아리 크리스마스"
            className="rounded-lg border px-3 py-2 read-only:bg-field"
          />
          <span className={`text-right text-sm ${length > GROUP_NAME_MAX ? 'text-danger' : 'text-muted'}`}>
            {length}/{GROUP_NAME_MAX}
          </span>
        </label>

        <div className="flex flex-col gap-1">
          <label className="flex items-center justify-between gap-4">
            <span className="font-semibold">모두 마니또</span>
            <input
              type="checkbox"
              role="switch"
              checked={allManito}
              disabled={busy}
              onChange={(e) => setAllManito(e.target.checked)}
              className="size-5 accent-primary"
            />
          </label>
          <p className="text-sm text-subtle">
            켜면 모든 멤버가 마니또 선물을 1개씩 만들어야 들어올 수 있어요. 만든 뒤에는 바꿀 수 없어요
          </p>
          <p className="text-xs text-faint">
            {allManito ? '그룹은 나갈 수 없어요 · 마니또 선물은 고칠 수만 있고 취소할 수 없어요' : '그룹은 나갈 수 없어요'}
          </p>
        </div>

        <ul className="flex flex-col gap-1 rounded-lg bg-primary-soft p-3 text-sm">
          <li>{formatKst(openAt)}에 모든 선물이 함께 열려요</li>
          <li>최대 {GROUP_MEMBER_MAX}명 · 만든 사람도 일반 멤버예요</li>
        </ul>

        {problem === 'too_long' && (
          <p role="alert" className="text-center text-sm text-danger">
            그룹 이름은 {GROUP_NAME_MAX}자까지 쓸 수 있어요
          </p>
        )}
        {submit.status === 'failed' && (
          <p role="alert" className="text-center text-sm text-danger">
            {CREATE_FAILURE_MESSAGE[submit.reason]}
          </p>
        )}

        <button
          type="submit"
          disabled={!ready}
          className="btn-primary"
        >
          {submit.status === 'saving' ? '만드는 중…' : '만들기'}
        </button>
      </form>

      {submit.status === 'created' && (
        <InviteSheet
          title="🎉 그룹이 만들어졌어요!"
          code={submit.group.inviteCode}
          groupName={submit.name}
          onClose={() => {
            navigate(`/groups/${submit.group.groupId}`, { replace: true })
            // The box was a first save (FE-10); the notify sheet waits for the invite sheet so the two never stack.
            if (submit.withBox) void openNotifySheet()
          }}
        />
      )}
    </main>
  )
}
