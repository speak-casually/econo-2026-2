import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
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
    finishKakaoConsent(location.search, location.origin).then(({ to, returnState, outcome, fromSheet }) => {
      navigate(to, { replace: true, state: returnState })
      if (fromSheet) void openNotifySheet({ consent: outcome, returnState })
    })
  }, [navigate, openNotifySheet])

  return (
    <main role="status" className="flex min-h-[60svh] flex-col items-center justify-center gap-3 p-6 text-sm text-muted">
      <span className="size-6 animate-spin rounded-full border-2 border-line border-t-subtle" />
      카카오톡 권한을 확인하는 중이에요
    </main>
  )
}
