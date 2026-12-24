import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { OCCASION } from '../lib/occasion'
import { useAuth } from '../auth/auth'
import { Icon } from '../design/Svg'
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
import { Loading, STOP_ACTION, StopView } from '../features/group/StopView'
import { useNotifySheet } from '../features/notify/notify'
import { countChars } from '../lib/text'
import { NOT_OPEN_MESSAGE, raisedMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { fetchAppConfig, formatKst, isBeforeOpen, phaseAt } from '../lib/time'

type Load = { status: 'loading' | 'error' } | { status: 'not_open' | 'open' | 'closed'; openAt: Date }

type Submit =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'failed'; reason: Exclude<CreateFailure, 'closed'> }
  | { status: 'created'; group: CreatedGroup; name: string; withBox: boolean }

export function GroupCreatePage() {
  const isAdmin = useAuth().session?.user.app_metadata.role === 'admin'
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    fetchAppConfig().then(
      (config) => {
        if (stale) return
        const now = new Date()
        const status =
          isBeforeOpen(config.serviceOpenAt, now, isAdmin) ? 'not_open'
          : phaseAt(config, now) === 'gifting' ? 'open'
          : 'closed'
        setLoad({ status, openAt: config.openAt })
      },
      (e) => {
        console.error('app config load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [isAdmin, attempt])

  switch (load.status) {
    case 'loading':
      return <Loading>불러오는 중이에요</Loading>
    case 'error':
      return (
        <StopView icon="info" title="화면을 불러오지 못했어요">
          <button
            type="button"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            {...STOP_ACTION}
          >
            다시 시도
          </button>
        </StopView>
      )
    case 'not_open':
      return (
        <StopView title={NOT_OPEN_MESSAGE} text={`${OCCASION.notOpenFrom}그룹을 만들 수 있어요`} icon="cal">
          <Link to="/" {...STOP_ACTION}>
            홈으로
          </Link>
        </StopView>
      )
    case 'closed':
      return (
        <StopView title="그룹 만들기가 마감됐어요" text={`그룹 만들기와 참여가 끝났어요. 선물은 ${formatKst(load.openAt)}에 열려요.`}>
          <Link to="/" {...STOP_ACTION}>
            홈으로
          </Link>
        </StopView>
      )
    case 'open':
      return <GroupForm openAt={load.openAt} onClosed={() => setLoad({ status: 'closed', openAt: load.openAt })} />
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
  // create_group has no idempotency key, so after a timeout the user checks 내 그룹 instead of pressing 만들기 again.
  const unsure = submit.status === 'failed' && submit.reason === 'timed_out'
  const busy = submit.status === 'saving' || submit.status === 'created' || unsure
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
            let group: CreatedGroup
            try {
              group = await createGroup(name, true, box)
            } catch (err) {
              if (createFailure(err) === 'timed_out') {
                setBoxStep(false)
                setSubmit({ status: 'failed', reason: 'timed_out' })
              }
              throw err
            }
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
    <>
      <form onSubmit={create} className="pad stack">
        <div>
          <h2 className="hand" style={{ margin: 0, fontSize: 28, lineHeight: 1.3 }}>
            비공개 그룹 만들기
          </h2>
          <p className="muted" style={{ margin: '2px 0 0' }}>
            초대받은 친구들끼리만 선물을 주고받아요
          </p>
        </div>

        <label className="field">
          <span>
            그룹 이름
            <span className={`count tnum${length > GROUP_NAME_MAX ? ' over' : ''}`}>
              {length}/{GROUP_NAME_MAX}
            </span>
          </span>
          {/* No maxLength: it counts UTF-16 units and would cut emoji names short; validateGroupName counts code points. */}
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setSubmit({ status: 'idle' })
            }}
            readOnly={busy}
            placeholder={OCCASION.groupExample}
            className="input"
            aria-invalid={problem === 'too_long' || undefined}
            aria-describedby={problem === 'too_long' ? 'group-name-error' : undefined}
          />
        </label>

        <div className="panel">
          <div className="row">
            <div className="grow">
              <div>마니또</div>
              <div className="muted small">
                켜면 모든 멤버가 마니또 선물을 1개씩 만들어야 들어올 수 있어요. 만든 뒤에는 바꿀 수 없어요
              </div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                aria-label="마니또"
                checked={allManito}
                disabled={busy}
                onChange={(e) => setAllManito(e.target.checked)}
              />
              <span />
            </label>
          </div>
          {allManito && (
            <p className="muted small" style={{ margin: '8px 0 0' }}>
              마니또 선물은 고칠 수만 있고 취소할 수 없어요
            </p>
          )}
        </div>

        <div className="notice">
          <Icon name="info" />
          <span>
            {formatKst(openAt)}에 모든 선물이 함께 열려요
            <br />
            최대 {GROUP_MEMBER_MAX}명 · 만든 사람도 일반 멤버예요
          </span>
        </div>

        {problem === 'too_long' && (
          <div className="notice warn" role="alert" id="group-name-error">
            <Icon name="info" />
            <span>그룹 이름은 {GROUP_NAME_MAX}자까지 쓸 수 있어요</span>
          </div>
        )}
        {submit.status === 'failed' && (
          <div className="notice warn" role="alert">
            <Icon name="info" />
            <span>{CREATE_FAILURE_MESSAGE[submit.reason]}</span>
          </div>
        )}
        {unsure && (
          <Link to="/me" className="btn w-full">
            내 그룹 보기
          </Link>
        )}

        <button type="submit" disabled={!ready} className="btn primary w-full">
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
    </>
  )
}
