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
import { InviteSheet } from '../features/group/InviteSheet'
import { Loading, STOP_ACTION, StopView } from '../features/group/StopView'
import { countChars } from '../lib/text'
import { NOT_OPEN_MESSAGE, raisedMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { fetchAppConfig, isBeforeOpen } from '../lib/time'

type Load = { status: 'loading' | 'error' | 'not_open' | 'open' }

type Submit =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'failed'; reason: CreateFailure }
  | { status: 'created'; group: CreatedGroup; name: string }

export function GroupCreatePage() {
  const isAdmin = useAuth().session?.user.app_metadata.role === 'admin'
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    fetchAppConfig().then(
      (config) => {
        if (!stale) setLoad({ status: isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin) ? 'not_open' : 'open' })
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
    case 'open':
      return <GroupForm />
  }
}

function GroupForm() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [allManito, setAllManito] = useState(false)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })

  const problem = validateGroupName(name)
  // create_group has no idempotency key, so after a timeout the user checks 내 그룹 instead of pressing 만들기 again.
  const unsure = submit.status === 'failed' && submit.reason === 'timed_out'
  const busy = submit.status === 'saving' || submit.status === 'created' || unsure
  const ready = !problem && !busy
  const length = countChars(name.trim())

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    setSubmit({ status: 'saving' })
    try {
      const group = await createGroup(name, allManito)
      setSubmit({ status: 'created', group, name: name.trim() })
    } catch (err) {
      console.error('group create failed', err)
      // RequireProfile sends the dropped session to /login and back here.
      if (raisedMessage(err) === 'not_authenticated') return void supabase.auth.signOut({ scope: 'local' })
      setSubmit({ status: 'failed', reason: createFailure(err) })
    }
  }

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
                켜면 모두가 마니또 선물을 하나씩 준비하는 그룹이 돼요. 만든 뒤에는 바꿀 수 없어요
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
            그룹을 만든 사람이 그룹장이 되어 개봉일을 정해요
            <br />
            개봉일은 만든 뒤에 정해요 · 최대 {GROUP_MEMBER_MAX}명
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
          onClose={() => navigate(`/groups/${submit.group.groupId}`, { replace: true })}
        />
      )}
    </>
  )
}
