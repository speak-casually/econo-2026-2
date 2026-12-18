import { useEffect, useEffectEvent, useState } from 'react'
import { useBlocker, useNavigate } from 'react-router'
import { Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { fetchAppConfig, formatKst } from '../../lib/time'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import {
  channelSaveFailure,
  CONSENT_MESSAGE,
  EMAIL_INVALID_MESSAGE,
  fetchKakaoReady,
  fetchNotifySettings,
  requiredSheetSkips,
  setNotifyChannel,
  startKakaoConsent,
  validateEmail,
  type ConsentOutcome,
  type NotifyChannel,
  type NotifySettings,
} from './notify'

// required: nothing closes the sheet until a channel is saved.
type SheetLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; kakaoReady: boolean; required: boolean; openAt: Date }

// The sheet asks for a channel and stays until one is saved. It calls onDone at once when the backend has nowhere
// to save one, or, unless change is set, when a channel is already saved. With change (FE-12) it opens on the
// saved channel and then closes like any sheet; closing calls onDone(false).
export function NotifyChannelSheet({
  userId,
  accountEmail,
  consent,
  returnState,
  change,
  onDone,
}: {
  userId: string
  accountEmail: string
  consent?: ConsentOutcome
  returnState?: unknown
  change: boolean
  onDone(goOn: boolean): void
}) {
  const navigate = useNavigate()
  const [load, setLoad] = useState<SheetLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [choice, setChoice] = useState<NotifyChannel | null>(null)
  const [email, setEmail] = useState(accountEmail)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<string | null>(consent && consent !== 'connected' ? CONSENT_MESSAGE[consent] : null)

  const skip = useEffectEvent(() => onDone(true))
  const loaded = useEffectEvent((settings: NotifySettings, kakaoReady: boolean, openAt: Date) => {
    if (settings.email) setEmail(settings.email)
    setChoice(consent === 'connected' && kakaoReady ? 'kakao' : settings.channel)
    setLoad({ status: 'ready', kakaoReady, required: !change && !settings.channel, openAt })
  })

  useEffect(() => {
    let stale = false
    async function run() {
      const [settings, config] = await Promise.all([fetchNotifySettings(userId), fetchAppConfig()])
      if (stale) return
      if (!settings || (!change && requiredSheetSkips(settings, config, new Date()))) return skip()
      const kakaoReady = await fetchKakaoReady()
      if (!stale) loaded(settings, kakaoReady, config.openAt)
    }
    run().catch((e) => {
      console.error('notify sheet load failed', e)
      if (!stale) setLoad({ status: 'error' })
    })
    return () => {
      stale = true
    }
  }, [userId, change, attempt])

  const shown = load.status !== 'loading'
  const required = load.status === 'ready' ? load.required : !change
  // The back button is an in-app navigation the router can refuse; the sheet stays and so does the page under it.
  // Not while loading failed: then the sheet can be skipped, and so can the back button.
  const blocker = useBlocker(
    ({ historyAction }) => historyAction === 'POP' && shown && required && load.status !== 'error',
  )
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  if (!shown) return null

  const kakaoReady = load.status === 'ready' && load.kakaoReady
  const emailProblem = choice === 'email' ? validateEmail(email) : null
  const canSave = !saving && (choice === 'kakao' ? kakaoReady : choice === 'email' && !emailProblem)

  function allowKakao() {
    const failed = startKakaoConsent({ returnState, change })
    if (failed) setNote(CONSENT_MESSAGE[failed])
  }

  async function save() {
    if (!choice) return
    setSaving(true)
    setNote(null)
    try {
      await setNotifyChannel(choice, email)
      return onDone(true)
    } catch (e) {
      console.error('set_notify_channel failed', e)
      const failure = channelSaveFailure(e)
      switch (failure) {
        case 'deadline_passed':
          return onDone(true)
        case 'profile_required':
          onDone(false)
          return navigate('/profile/setup')
        case 'kakao_not_ready':
          setNote('카카오톡 메시지 권한을 먼저 허용해 주세요')
          break
        case 'invalid_email':
          setNote(EMAIL_INVALID_MESSAGE)
          break
        case 'failed':
          setNote(SAVE_FAILURE_MESSAGE.failed)
      }
      setSaving(false)
    }
  }

  return (
    <Sheet aria-labelledby="notify-sheet-title" locked={required} onClose={() => onDone(false)}>
      <h2 className="hand" id="notify-sheet-title" style={{ fontSize: 24, lineHeight: 1.25, marginBottom: 10 }}>
        {load.status === 'ready' && `${formatKst(load.openAt)}에 `}선물이 열리면 어디로 알려 드릴까요?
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
          <div className="panel" role="radiogroup" aria-label="알림 받을 곳" style={{ padding: '2px 14px' }}>
            <div className="check" style={{ borderBottom: '1px solid var(--line)', alignItems: 'center' }}>
              <label className="contents">
                <input
                  type="radio"
                  name="notify-channel"
                  checked={choice === 'kakao'}
                  disabled={!kakaoReady || saving}
                  onChange={() => setChoice('kakao')}
                />
                <span className="grow">
                  카카오톡
                  <br />
                  <span className="muted small">{kakaoReady ? '메시지 권한을 허용했어요' : '권한을 허용하면 고를 수 있어요'}</span>
                </span>
              </label>
              <button type="button" className="btn sm" onClick={allowKakao} disabled={saving}>
                권한 허용
              </button>
            </div>
            <label className="check">
              <input
                type="radio"
                name="notify-channel"
                checked={choice === 'email'}
                disabled={saving}
                onChange={() => setChoice('email')}
              />
              <span className="grow">이메일</span>
            </label>
            {choice === 'email' && (
              <div style={{ padding: '0 0 12px' }}>
                <input
                  className="input"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={saving}
                  placeholder="name@example.com"
                  aria-label="알림 받을 이메일"
                  aria-invalid={!!emailProblem}
                  autoComplete="email"
                />
                {emailProblem && (
                  <div className="small" style={{ color: 'var(--holly)', marginTop: 6 }}>
                    {EMAIL_INVALID_MESSAGE}
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="muted small" style={{ margin: '10px 0 0' }}>
            이메일은 입력한 주소로만 보내요. 주소를 다시 확인해 주세요
          </p>
        </>
      )}

      {(load.status !== 'error' || !required) && (
        <div className="row" style={{ marginTop: 14 }}>
          {!required && (
            <form method="dialog" className="contents">
              <button type="submit" className="btn block">
                닫기
              </button>
            </form>
          )}
          {load.status !== 'error' && (
            <button type="button" className="btn primary block" onClick={save} disabled={!canSave}>
              {saving ? '저장 중…' : '저장'}
            </button>
          )}
        </div>
      )}
    </Sheet>
  )
}
