import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { postLoginPath, signInWithKakao, signInWithToss, useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { SceneHeader } from '../app/pages'
import { Icon } from '../design/Svg'
import { IntroButton } from '../features/intro'
import { detectInAppBrowser, kakaoExternalUrl } from '../lib/inApp'
import { supabase } from '../lib/supabase'
import { TOSS } from '../lib/toss'

export function LoginPage() {
  const { session, profile, loading, error } = useAuth()
  const [params] = useSearchParams()
  const returnTo = params.get('returnTo')
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(params.has('error'))

  // Back from the Kakao page restores this page from bfcache with the button still pending.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setPending(false)
    addEventListener('pageshow', reset)
    return () => removeEventListener('pageshow', reset)
  }, [])

  if (loading || error) return <AuthPending />
  if (session) return <Navigate to={postLoginPath(profile, returnTo)} replace />

  async function start() {
    setFailed(false)
    setPending(true)
    try {
      await (TOSS ? signInWithToss() : signInWithKakao(returnTo ?? '/'))
    } catch (e) {
      console.error(e)
      setFailed(true)
      setPending(false)
    }
  }

  return (
    <div className="desk desksplit">
      <SceneHeader height={380}>
        <div className="hand" style={{ fontSize: 64, lineHeight: 1, color: 'var(--snow)', textShadow: '0 2px 18px rgb(var(--hero-shadow) / .6)' }}>
          Eveday
        </div>
        <div className="pen" style={{ fontSize: 26, color: 'var(--accent)', marginTop: 8 }}>
          {TOSS ? '눈 오는 날, 마음을 걸어요' : '눈 오는 밤, 마음을 걸어요'}
        </div>
      </SceneHeader>
      <div className="pad stack" style={{ paddingTop: 22 }}>
        <div style={{ textAlign: 'center' }}>
          <h2 className="hand" style={{ fontSize: 26, margin: 0 }}>
            시작하기
          </h2>
          <p className="muted" style={{ margin: '2px 0 0', textWrap: 'balance' }}>
            모두가 보는 트리에 편지를 걸고, 친구끼리 선물 상자를 주고받아요
          </p>
        </div>
        {failed && (
          <div className="notice warn" role="alert">
            <Icon name="info" />
            <span>{TOSS ? '시작하지 못했어요. 토스 앱을 최신 버전으로 업데이트하고 다시 눌러 주세요' : '카카오 로그인을 마치지 못했어요. 다시 눌러 주세요'}</span>
          </div>
        )}
        {TOSS ? (
          <button type="button" className="btn primary block" onClick={start} disabled={pending} style={{ height: 52 }}>
            {pending ? '시작하는 중…' : '시작하기'}
          </button>
        ) : (
          <button type="button" className="btn kakao block flex" onClick={start} disabled={pending} style={{ height: 52 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 4C6.5 4 2 7.4 2 11.6c0 2.7 1.8 5 4.6 6.4l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.4 10-7.7S17.5 4 12 4z"
                fill="#191600"
              />
            </svg>
            카카오로 시작하기
          </button>
        )}
        <IntroButton />
        {!TOSS && detectInAppBrowser(navigator.userAgent) === 'kakaotalk' && (
          <a className="small" href={kakaoExternalUrl(withoutError(location.href))} style={{ textAlign: 'center', color: 'var(--ink-2)' }}>
            다른 브라우저로 열기
          </a>
        )}
        {import.meta.env.DEV && <DevEmailLogin />}
      </div>
    </div>
  )
}

// The other browser starts fresh; only returnTo carries over.
function withoutError(href: string): string {
  const url = new URL(href)
  url.searchParams.delete('error')
  return url.href
}

// Seed accounts (backend/supabase/seed.sql) can sign in locally without Kakao keys.
function DevEmailLogin() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setPending(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    setPending(false)
    setError(error?.message ?? null)
  }

  return (
    <form onSubmit={submit} className="panel stack" style={{ borderStyle: 'dashed', gap: 8 }}>
      <h3 style={{ margin: 0 }}>개발용 이메일 로그인</h3>
      <input name="email" type="email" required placeholder="user@local.test" aria-label="이메일" className="input" />
      <input name="password" type="password" required placeholder="password123" aria-label="비밀번호" className="input" />
      <button type="submit" className="btn block" disabled={pending}>
        이메일로 로그인
      </button>
      {error && (
        <p role="alert" className="small" style={{ margin: 0, color: 'var(--holly)' }}>
          {error}
        </p>
      )}
    </form>
  )
}
