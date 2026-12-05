import { useEffect, useEffectEvent, useState } from 'react'
import { useBlocker, useNavigate } from 'react-router'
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
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-labelledby="notify-sheet-title"
      onCancel={(e) => required && e.preventDefault()}
      // Chromium may skip cancel on a repeated Escape and close anyway; the required sheet opens itself again.
      onClose={(e) => (required ? e.currentTarget.showModal() : onDone(false))}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => !required && e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-app rounded-t-2xl p-0 backdrop:bg-backdrop"
    >
      <div className="flex flex-col gap-4 px-4 pt-6 pb-8">
        <p id="notify-sheet-title" className="text-center text-lg font-semibold">
          {load.status === 'ready' && `${formatKst(load.openAt)}에 `}선물이 열리면 어디로 알려 드릴까요?
        </p>

        {load.status === 'error' ? (
          <div className="flex flex-col items-center gap-3">
            <p role="alert">알림 설정을 불러오지 못했어요</p>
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
            {required && (
              <button type="button" onClick={() => onDone(true)} className="text-sm text-muted underline">
                건너뛰기
              </button>
            )}
          </div>
        ) : (
          <>
            <div role="radiogroup" aria-label="알림 받을 곳" className="flex flex-col gap-2">
              <div className="flex items-center gap-2 rounded-lg border px-3 py-3">
                <label className={`flex flex-1 items-center gap-2 ${kakaoReady ? '' : 'text-faint'}`}>
                  <input
                    type="radio"
                    name="notify-channel"
                    checked={choice === 'kakao'}
                    disabled={!kakaoReady || saving}
                    onChange={() => setChoice('kakao')}
                    className="accent-primary"
                  />
                  카카오톡
                </label>
                <button
                  type="button"
                  onClick={allowKakao}
                  disabled={saving}
                  className="shrink-0 rounded-lg bg-kakao px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  권한 허용
                </button>
              </div>

              <div className="flex flex-col gap-2 rounded-lg border px-3 py-3">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="notify-channel"
                    checked={choice === 'email'}
                    disabled={saving}
                    onChange={() => setChoice('email')}
                    className="accent-primary"
                  />
                  이메일
                </label>
                {choice === 'email' && (
                  <>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      readOnly={saving}
                      aria-label="알림 받을 이메일"
                      aria-invalid={!!emailProblem}
                      autoComplete="email"
                      className="rounded-lg border bg-field px-3 py-2 text-sm"
                    />
                    {emailProblem && <p className="text-sm text-danger">{EMAIL_INVALID_MESSAGE}</p>}
                  </>
                )}
              </div>
            </div>

            <p className="text-center text-sm text-subtle">이메일은 입력한 주소로만 보내요. 주소를 다시 확인해 주세요</p>

            {note && (
              <p role="alert" className="text-center text-sm text-danger">
                {note}
              </p>
            )}

            <button type="button" onClick={save} disabled={!canSave} className="btn-primary">
              {saving ? '저장 중…' : '저장'}
            </button>
          </>
        )}

        {!required && (
          <form method="dialog">
            <button type="submit" className="w-full py-2 text-sm text-muted underline">
              닫기
            </button>
          </form>
        )}
      </div>
    </dialog>
  )
}
