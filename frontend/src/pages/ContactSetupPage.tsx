import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { StopView } from '../app/pages'
import { profileSetupPath, useAuth } from '../auth/auth'
import { Icon } from '../design/Svg'
import {
  CONTACT_FAILURE_MESSAGE,
  fetchNotifySettings,
  isRegistered,
  maskEmail,
  maskPhone,
  normalizeContactTarget,
  requestContactCode,
  verifyContact,
  type ContactChannel,
  type ContactFailure,
} from '../features/notify/notify'
import { useCountdown } from '../lib/countdown'
import { NOT_OPEN_MESSAGE } from '../lib/errors'
import { safeReturnTo } from '../lib/returnTo'
import { fetchAppConfig, formatKst, phaseAt, type AppConfig } from '../lib/time'

type Load =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; skip: boolean; config: AppConfig | null }

export type ContactStep =
  | { kind: 'enter'; sending: boolean }
  | {
      kind: 'code'
      channel: ContactChannel
      target: string
      expiresAt: Date
      code: string
      busy: 'idle' | 'resending' | 'verifying'
    }

const OPEN_UNKNOWN = new Date(0)

function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export type ContactSetupViewProps = {
  openAtLabel: string
  channel: ContactChannel
  target: string
  agreed: boolean
  step: ContactStep
  note: string | null
  now: number
  codeInputRef?: RefObject<HTMLInputElement | null>
  onChannelChange(next: ContactChannel): void
  onTargetChange(next: string): void
  onAgreedChange(agreed: boolean): void
  onCodeChange(code: string): void
  onRequestCode(): void
  onVerifyCode(): void
}

export function ContactSetupView({
  openAtLabel,
  channel,
  target,
  agreed,
  step,
  note,
  now,
  codeInputRef,
  onChannelChange,
  onTargetChange,
  onAgreedChange,
  onCodeChange,
  onRequestCode,
  onVerifyCode,
}: ContactSetupViewProps) {
  const isBusy = step.kind === 'enter' ? step.sending : step.busy !== 'idle'
  const normalized = normalizeContactTarget(channel, target)
  const targetProblem =
    target.trim() && !normalized
      ? channel === 'sms'
        ? CONTACT_FAILURE_MESSAGE.invalid_phone
        : CONTACT_FAILURE_MESSAGE.invalid_email
      : null
  const canSend = !isBusy && agreed && normalized !== null

  const remainingMs = step.kind === 'code' ? step.expiresAt.getTime() - now : 0
  const expired = step.kind === 'code' && remainingMs <= 0
  const canVerify = step.kind === 'code' && !isBusy && step.code.length === 6 && !expired

  return (
    <div className="pad stack">
      <div style={{ textAlign: 'center', marginTop: 4 }}>
        <span className="chip gold tnum" style={{ marginBottom: 8 }}>
          1 / 2 단계
        </span>
        <h2 className="hand" style={{ fontSize: 26, margin: 0 }}>
          알림 받을 곳 등록
        </h2>
        <p className="muted" style={{ margin: '4px 0 0' }}>
          {openAtLabel}에 선물이 열리면 알려 드릴게요
        </p>
        <p className="muted small" style={{ margin: '2px 0 0' }}>
          전화번호와 이메일 중 하나를 필수로 인증해 주세요
        </p>
      </div>

      <div className="seg" role="group" aria-label="알림 받을 방법">
        <button type="button" aria-pressed={channel === 'sms'} disabled={isBusy} onClick={() => onChannelChange('sms')}>
          전화번호 (문자)
        </button>
        <button
          type="button"
          aria-pressed={channel === 'email'}
          disabled={isBusy}
          onClick={() => onChannelChange('email')}
        >
          이메일
        </button>
      </div>

      <form
        className="panel stack"
        style={{ gap: 10 }}
        onSubmit={(e) => {
          e.preventDefault()
          if (step.kind === 'enter' && canSend) onRequestCode()
        }}
      >
        <label className="field">
          <span>{channel === 'sms' ? '전화번호' : '이메일'}</span>
          <input
            className="input"
            type={channel === 'sms' ? 'tel' : 'email'}
            inputMode={channel === 'sms' ? 'numeric' : 'email'}
            autoComplete={channel === 'sms' ? 'tel' : 'email'}
            placeholder={channel === 'sms' ? '010-1234-5678' : 'name@example.com'}
            aria-invalid={!!targetProblem}
            value={target}
            readOnly={isBusy}
            onChange={(e) => onTargetChange(e.target.value)}
          />
        </label>
        {targetProblem && (
          <div className="small" style={{ color: 'var(--holly)' }}>
            {targetProblem}
          </div>
        )}

        <label className="check">
          <input
            type="checkbox"
            checked={agreed}
            disabled={isBusy}
            onChange={(e) => onAgreedChange(e.target.checked)}
          />
          <span className="grow small">
            [필수] 12/25 개봉 알림 발송을 위해 {channel === 'sms' ? '전화번호를' : '이메일을'} 수집해요. 2027-01-31에
            삭제돼요
          </span>
        </label>

        {step.kind === 'enter' && (
          <button type="submit" className="btn primary block" disabled={!canSend}>
            {step.sending ? '보내는 중…' : '인증번호 받기'}
          </button>
        )}
      </form>

      {step.kind === 'code' && (
        <form
          className="panel stack"
          style={{ gap: 10 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (canVerify) onVerifyCode()
          }}
        >
          <p className="small" style={{ margin: 0 }}>
            {step.channel === 'sms' ? maskPhone(step.target) : maskEmail(step.target)}(으)로 보낸 6자리를 입력해 주세요
          </p>
          <label className="field">
            <span>인증번호 6자리</span>
            <input
              ref={codeInputRef}
              className="input tnum"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={step.code}
              readOnly={isBusy}
              onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
          <div className="row between small muted">
            <span className="tnum">
              {expired ? '인증번호가 만료됐어요' : `남은 시간 ${formatRemaining(remainingMs)}`}
            </span>
            <button type="button" className="btn sm" disabled={!canSend} onClick={onRequestCode}>
              {step.busy === 'resending' ? '보내는 중…' : '다시 받기'}
            </button>
          </div>
          <button type="submit" className="btn primary block" disabled={!canVerify}>
            {step.busy === 'verifying' ? '확인 중…' : '인증하고 프로필 설정으로'}
          </button>
        </form>
      )}

      {note && (
        <div className="notice warn" role="alert">
          <Icon name="info" />
          <span>{note}</span>
        </div>
      )}
    </div>
  )
}

export function ContactSetupPage() {
  const { session, profile } = useAuth()
  const navigate = useNavigate()
  const returnTo = safeReturnTo(useSearchParams()[0].get('returnTo'))
  const nextProfilePath = profileSetupPath(returnTo)

  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [channel, setChannel] = useState<ContactChannel>('sms')
  const [target, setTarget] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [step, setStep] = useState<ContactStep>({ kind: 'enter', sending: false })
  const [note, setNote] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const codeInputRef = useRef<HTMLInputElement>(null)

  const userId = session?.user.id
  const isAdmin = session?.user.app_metadata.role === 'admin'

  useEffect(() => {
    if (!userId || profile) return
    let stale = false
    Promise.all([
      fetchNotifySettings(userId),
      fetchAppConfig().catch((e: unknown) => {
        console.error('app config load failed', e)
        return null
      }),
    ]).then(
      ([settings, config]) => {
        if (stale) return
        const registered = settings !== null && isRegistered(settings)
        const opened = config !== null && phaseAt(config, new Date()) === 'opened'
        setLoad({ status: 'ready', skip: registered || opened, config })
      },
      (e: unknown) => {
        console.error('contact setup load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [userId, profile, attempt])

  const inCodeStep = step.kind === 'code'
  useEffect(() => {
    if (!inCodeStep) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [inCodeStep])

  const codeFocusKey = step.kind === 'code' ? `${step.channel}:${step.target}:${step.expiresAt.getTime()}` : null
  useEffect(() => {
    if (codeFocusKey) codeInputRef.current?.focus()
  }, [codeFocusKey])

  const serviceOpenAt = load.status === 'ready' && load.config ? load.config.serviceOpenAt : OPEN_UNKNOWN
  const serviceOpened = useCountdown(serviceOpenAt).done

  if (!session) return null
  if (profile) return <Navigate to={returnTo} replace />
  if (load.status === 'loading') return null

  const goToProfile = () => navigate(nextProfilePath, { replace: true, state: { contactVerified: true } })

  if (load.status === 'error')
    return (
      <div className="pad stack">
        <div style={{ textAlign: 'center', marginTop: 4 }}>
          <span className="chip gold tnum" style={{ marginBottom: 8 }}>
            1 / 2 단계
          </span>
          <h2 className="hand" style={{ fontSize: 26, margin: 0 }}>
            알림 받을 곳 등록
          </h2>
        </div>
        <div className="notice warn" role="alert">
          <Icon name="info" />
          <span>알림 설정을 불러오지 못했어요</span>
        </div>
        <button
          type="button"
          className="btn primary block"
          onClick={() => {
            setLoad({ status: 'loading' })
            setAttempt((n) => n + 1)
          }}
        >
          다시 시도
        </button>
      </div>
    )

  if (!isAdmin && !serviceOpened)
    return (
      <StopView title={NOT_OPEN_MESSAGE} text="12/21 00:00부터 프로필을 만들고 카드를 걸 수 있어요" icon="cal">
        <Link to="/" className="btn primary">
          홈으로
        </Link>
      </StopView>
    )

  if (load.skip) return <Navigate to={nextProfilePath} replace />

  function handleChannelChange(next: ContactChannel) {
    if (next === channel) return
    setChannel(next)
    setTarget('')
    setStep({ kind: 'enter', sending: false })
    setNote(null)
  }

  function handleTargetChange(next: string) {
    setTarget(next)
    if (step.kind === 'code') setStep({ kind: 'enter', sending: false })
    if (note) setNote(null)
  }

  function handleCodeChange(nextCode: string) {
    setStep((prev) => (prev.kind === 'code' ? { ...prev, code: nextCode } : prev))
  }

  async function handleRequestCode() {
    const normalized = normalizeContactTarget(channel, target)
    if (!agreed || !normalized) return
    if (step.kind === 'enter' && step.sending) return
    if (step.kind === 'code' && step.busy !== 'idle') return

    const resending = step.kind === 'code'
    setNote(null)
    setStep(resending ? { ...step, busy: 'resending' } : { kind: 'enter', sending: true })

    try {
      const expiresAt = await requestContactCode(channel, normalized)
      setNow(Date.now())
      setStep({ kind: 'code', channel, target: normalized, expiresAt, code: '', busy: 'idle' })
    } catch (e) {
      const failure: ContactFailure = typeof e === 'string' && e in CONTACT_FAILURE_MESSAGE ? (e as ContactFailure) : 'failed'
      if (failure === 'deadline_passed') {
        goToProfile()
        return
      }
      setNote(CONTACT_FAILURE_MESSAGE[failure])
      setStep((prev) => (prev.kind === 'code' ? { ...prev, busy: 'idle' } : { kind: 'enter', sending: false }))
    }
  }

  async function handleVerifyCode() {
    if (step.kind !== 'code' || step.busy !== 'idle' || step.code.length !== 6) return
    if (step.expiresAt.getTime() <= Date.now()) return

    const { channel: codeChannel, code } = step
    setNote(null)
    setStep({ ...step, busy: 'verifying' })

    const failure = await verifyContact(codeChannel, code).catch((e: unknown): ContactFailure => {
      console.error('verify_contact threw', e)
      return 'failed'
    })

    if (!failure || failure === 'deadline_passed') {
      goToProfile()
      return
    }

    if (failure === 'failed') {
      setStep((prev) => (prev.kind === 'code' ? { ...prev, busy: 'idle' } : prev))
      setNote('인증번호를 확인하지 못했어요. 잠시 후 다시 시도해 주세요')
      return
    }

    setStep((prev) => (prev.kind === 'code' ? { ...prev, code: '', busy: 'idle' } : prev))
    setNote(CONTACT_FAILURE_MESSAGE[failure])
  }

  return (
    <ContactSetupView
      openAtLabel={load.config ? formatKst(load.config.openAt) : '12/25'}
      channel={channel}
      target={target}
      agreed={agreed}
      step={step}
      note={note}
      now={now}
      codeInputRef={codeInputRef}
      onChannelChange={handleChannelChange}
      onTargetChange={handleTargetChange}
      onAgreedChange={setAgreed}
      onCodeChange={handleCodeChange}
      onRequestCode={() => void handleRequestCode()}
      onVerifyCode={() => void handleVerifyCode()}
    />
  )
}
