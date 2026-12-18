import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { WaitView } from '../auth/AuthPending'
import { finishKakaoConsent, useNotifySheet } from '../features/notify/notify'

// Kakao sends the user here after the 권한 허용 consent screen. Every outcome, success or failure, goes back to
// the screen the sheet was on and reopens the sheet, which shows the outcome. Without a stored trip it goes home.
export function KakaoConsentCallbackPage() {
  const navigate = useNavigate()
  const openNotifySheet = useNotifySheet()
  // A Kakao code works once, and StrictMode runs effects twice in development.
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    finishKakaoConsent(location.search, location.origin).then(({ to, reopen, fromSheet }) => {
      navigate(to, { replace: true, state: reopen.returnState })
      if (fromSheet) void openNotifySheet(reopen)
    })
  }, [navigate, openNotifySheet])

  return (
    <WaitView spinning>
      <div className="hand" style={{ fontSize: 28 }} role="status">
        카카오톡 권한을 확인하는 중이에요
      </div>
      <p className="muted">
        끝나면 알림 받을 곳으로 돌아가요
      </p>
    </WaitView>
  )
}
