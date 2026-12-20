import { useEffect, useEffectEvent, useState } from 'react'
import { useBlocker, useNavigate } from 'react-router'
import { Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { fetchAppConfig, formatKst } from '../../lib/time'
import {
  CONTACT_FAILURE_MESSAGE,
  fetchNotifySettings,
  isRegistered,
  maskEmail,
  maskPhone,
  requestContactCode,
  requiredSheetSkips,
  validateEmail,
  validatePhone,
  verifyContact,
  type ContactChannel,
  type ContactFailure,
  type NotifySettings,
} from './notify'

type SheetLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; settings: NotifySettings; openAt: Date }

// choose: which way to receive. enter: consent and the phone or address. code: the 6 digits sent to target.
// more: one contact is in; the other is offered once.
type Step =
  | { kind: 'choose' }
  | { kind: 'enter'; channel: ContactChannel }
  | { kind: 'code'; channel: ContactChannel; target: string; expiresAt: Date }
  | { kind: 'more' }

const NAME: Record<ContactChannel, string> = { sms: '전화번호', email: '이메일' }

const countdown = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// The sheet asks for a phone or an email, verified by a 6-digit code, and stays until one is registered. It calls
// onDone at once when one is, unless change is set (FE-12): then it opens on channel, or on the choice, and closes
// like any sheet; closing calls onDone(false).
export function ContactSheet({
  userId,
  change,
  channel,
  onDone,
}: {
  userId: string
  change: boolean
  channel?: ContactChannel
  onDone(goOn: boolean): void
}) {
  const navigate = useNavigate()
  const [load, setLoad] = useState<SheetLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [step, setStep] = useState<Step>(channel ? { kind: 'enter', channel } : { kind: 'choose' })
  const [agreed, setAgreed] = useState(false)
  const [target, setTarget] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  // A daily cap was hit, or the service failed twice in a row: no code can come for now, so the locked sheet
  // offers a way out. A wrong number or code never counts.
  const [limited, setLimited] = useState(false)
  const [systemFailures, setSystemFailures] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  const skip = useEffectEvent(() => onDone(true))
  useEffect(() => {
    let stale = false
    Promise.all([fetchNotifySettings(userId), fetchAppConfig()]).then(
      ([settings, config]) => {
        if (stale) return
        if (!settings || (!change && requiredSheetSkips(settings, config, new Date()))) return skip()
        setLoad({ status: 'ready', settings, openAt: config.openAt })
      },
      (e) => {
        console.error('contact sheet load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [userId, change, attempt])

  const coding = step.kind === 'code'
  useEffect(() => {
    if (!coding) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [coding])

  const shown = load.status !== 'loading'
  // Locked until a contact is registered. Not while loading failed: then the sheet can be skipped.
  const required = !change && !(load.status === 'ready' && isRegistered(load.settings))
  // The back button is an in-app navigation the router can refuse; the sheet stays and so does the page under it.
  const blocker = useBlocker(({ historyAction }) => historyAction === 'POP' && shown && required && load.status !== 'error')
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  if (!shown) return null

  function start(next: ContactChannel) {
    setStep({ kind: 'enter', channel: next })
    setAgreed(false)
    setTarget('')
    setNote(null)
  }

  // deadline_passed and profile_required end the sheet; anything else stays on it as a note.
  function failed(failure: ContactFailure) {
    if (failure === 'deadline_passed') return onDone(true)
    if (failure === 'profile_required') {
      onDone(false)
      return navigate('/profile/setup')
    }
    if (failure === 'limit_reached') setLimited(true)
    if (failure === 'failed') systemFailed()
    setNote(CONTACT_FAILURE_MESSAGE[failure])
  }

  const systemFailed = () => setSystemFailures((n) => n + 1)

  async function send(ch: ContactChannel, value: string) {
    setBusy(true)
    setNote(null)
    try {
      const expiresAt = await requestContactCode(ch, value)
      setSystemFailures(0)
      setCode('')
      setNow(Date.now())
      setStep({ kind: 'code', channel: ch, target: value, expiresAt })
    } catch (e) {
      failed(typeof e === 'string' ? (e as ContactFailure) : 'failed')
    }
    setBusy(false)
  }

  async function confirm() {
    if (step.kind !== 'code' || load.status !== 'ready') return
    setBusy(true)
    setNote(null)
    const failure = await verifyContact(step.channel, code).catch((e: unknown): ContactFailure => {
      console.error('verify_contact threw', e)
      return 'failed'
    })
    setBusy(false)
    if (failure === 'failed') {
      systemFailed()
      return setNote('인증번호를 확인하지 못했어요. 잠시 후 다시 시도해 주세요')
    }
    if (failure) {
      setCode('')
      return failed(failure)
    }
    const settings = { ...load.settings }
    if (step.channel === 'sms') settings.phone = step.target
    else settings.email = step.target
    // The first contact offers the other; the my page's change, or a second contact, is done.
    if (change || (settings.phone && settings.email)) return onDone(true)
    setLoad({ ...load, settings })
    setStep({ kind: 'more' })
  }

  const enterProblem =
    step.kind !== 'enter' || !target.trim()
      ? null
      : step.channel === 'sms'
        ? validatePhone(target) ? null : CONTACT_FAILURE_MESSAGE.invalid_phone
        : validateEmail(target) ? CONTACT_FAILURE_MESSAGE.invalid_email : null
  const normalized = step.kind !== 'enter' ? null : step.channel === 'sms' ? validatePhone(target) : validateEmail(target) ? null : target.trim()

  return (
    <Sheet aria-labelledby="contact-sheet-title" locked={required} onClose={() => onDone(false)}>
      <h2 className="hand" id="contact-sheet-title" style={{ fontSize: 24, lineHeight: 1.25, marginBottom: 10 }}>
        {load.status === 'ready' && `${formatKst(load.openAt)}에 `}선물이 열리면 알려 드릴게요
      </h2>

      {load.status === 'error' ? (
        <div className="stack" style={{ justifyItems: 'center' }}>
          <div className="notice warn" role="alert" style={{ width: '100%' }}>
            <Icon name="info" />
            <span>알림 설정을 불러오지 못했어요</span>
          </div>
          <button
            type="button"
            className="btn block"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            다시 시도
          </button>
          {required && (
            <button type="button" className="btn block" onClick={() => onDone(true)} style={{ background: 'transparent' }}>
              건너뛰기
            </button>
          )}
        </div>
      ) : (
        <>
          {note && (
            <div className="notice warn" role="alert" style={{ marginBottom: 8 }}>
              <Icon name="info" />
              <span>{note}</span>
            </div>
          )}
          {(limited || systemFailures >= 2) && required && (
            <button type="button" className="btn block" onClick={() => onDone(true)} style={{ marginBottom: 8 }}>
              나중에 하기
            </button>
          )}

          {step.kind === 'choose' && (
            <div className="stack" style={{ gap: 8 }}>
              <p className="muted small" style={{ margin: 0 }}>
                받을 방법을 하나 이상 등록해 주세요
              </p>
              <button type="button" className="btn primary block" onClick={() => start('sms')}>
                문자로 받기
              </button>
              <button type="button" className="btn block" onClick={() => start('email')}>
                이메일로 받기
              </button>
            </div>
          )}

          {step.kind === 'enter' && (
            <div className="stack" style={{ gap: 8 }}>
              <label className="check">
                <input type="checkbox" checked={agreed} disabled={busy} onChange={(e) => setAgreed(e.target.checked)} />
                <span className="grow small">
                  12/25 개봉 알림 발송을 위해 {NAME[step.channel]}{step.channel === 'sms' ? '를' : '을'} 수집해요.
                  2027-01-31에 삭제돼요
                </span>
              </label>
              <input
                className="input"
                type={step.channel === 'sms' ? 'tel' : 'email'}
                inputMode={step.channel === 'sms' ? 'numeric' : 'email'}
                autoComplete={step.channel === 'sms' ? 'tel' : 'email'}
                placeholder={step.channel === 'sms' ? '010-1234-5678' : 'name@example.com'}
                aria-label={NAME[step.channel]}
                aria-invalid={!!enterProblem}
                value={target}
                readOnly={busy}
                onChange={(e) => setTarget(e.target.value)}
              />
              {enterProblem && (
                <div className="small" style={{ color: 'var(--holly)' }}>
                  {enterProblem}
                </div>
              )}
              <button
                type="button"
                className="btn primary block"
                disabled={busy || !agreed || !normalized}
                onClick={() => normalized && send(step.channel, normalized)}
              >
                {busy ? '보내는 중…' : '인증번호 받기'}
              </button>
              {!channel && (
                <button type="button" className="btn sm" onClick={() => setStep({ kind: 'choose' })} disabled={busy}>
                  받을 방법 다시 고르기
                </button>
              )}
            </div>
          )}

          {step.kind === 'code' && (
            <div className="stack" style={{ gap: 8 }}>
              <p className="small" style={{ margin: 0 }}>
                {step.channel === 'sms' ? maskPhone(step.target) : maskEmail(step.target)}(으)로 보낸 6자리를 입력해 주세요
              </p>
              <input
                className="input tnum"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                aria-label="인증번호"
                value={code}
                readOnly={busy}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <div className="row small muted" style={{ justifyContent: 'space-between' }}>
                <span className="tnum">
                  {step.expiresAt.getTime() > now ? `남은 시간 ${countdown(step.expiresAt.getTime() - now)}` : '만료됐어요'}
                </span>
                <button type="button" className="btn sm" disabled={busy} onClick={() => send(step.channel, step.target)}>
                  다시 받기
                </button>
              </div>
              <button type="button" className="btn primary block" disabled={busy || code.length !== 6} onClick={confirm}>
                {busy ? '확인 중…' : '확인'}
              </button>
            </div>
          )}

          {step.kind === 'more' && load.status === 'ready' && (
            <div className="stack" style={{ gap: 8 }}>
              <div className="notice" role="status">
                <Icon name="bell" />
                <span>등록했어요. 다른 수단도 추가할까요?</span>
              </div>
              <button
                type="button"
                className="btn block"
                onClick={() => start(load.settings.phone ? 'email' : 'sms')}
              >
                {load.settings.phone ? '이메일로도 받기' : '문자로도 받기'}
              </button>
              <button type="button" className="btn primary block" onClick={() => onDone(true)}>
                건너뛰기
              </button>
            </div>
          )}
        </>
      )}

      {load.status !== 'error' && !required && step.kind !== 'more' && (
        <div className="row" style={{ marginTop: 14 }}>
          <form method="dialog" className="contents">
            <button type="submit" className="btn block">
              닫기
            </button>
          </form>
        </div>
      )}
    </Sheet>
  )
}
