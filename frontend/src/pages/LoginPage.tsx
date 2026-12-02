import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { postLoginPath, signInWithKakao, useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { detectInAppBrowser, kakaoExternalUrl } from '../lib/inApp'
import { supabase } from '../lib/supabase'

export function LoginPage() {
  const { session, profile, loading, error } = useAuth()
  const [params] = useSearchParams()
  const returnTo = params.get('returnTo')
  const [pending, setPending] = useState(false)
  const [kakaoFailed, setKakaoFailed] = useState(params.has('error'))

  // Back from the Kakao page restores this page from bfcache with the button still pending.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setPending(false)
    addEventListener('pageshow', reset)
    return () => removeEventListener('pageshow', reset)
  }, [])

  if (loading || error) return <AuthPending />
  if (session) return <Navigate to={postLoginPath(profile, returnTo)} replace />

  async function startKakao() {
    setKakaoFailed(false)
    setPending(true)
    try {
      await signInWithKakao(returnTo ?? '/')
    } catch (e) {
      console.error(e)
      setKakaoFailed(true)
      setPending(false)
    }
  }

  return (
    <main className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">시작하기</h1>
        <p className="mt-2">로그인하고 트리에 마음을 걸어요</p>
      </div>
      <button
        type="button"
        onClick={startKakao}
        disabled={pending}
        className="rounded-lg bg-[#FEE500] py-3 font-semibold text-black/85 disabled:opacity-50"
      >
        카카오로 시작하기
      </button>
      {kakaoFailed && (
        <p role="alert" className="text-center text-sm text-red-600">
          카카오 로그인을 마치지 못했어요. 다시 눌러 주세요
        </p>
      )}
      {detectInAppBrowser(navigator.userAgent) === 'kakaotalk' && (
        <a href={kakaoExternalUrl(withoutError(location.href))} className="text-center text-xs text-gray-500 underline">
          다른 브라우저로 열기
        </a>
      )}
      {import.meta.env.DEV && <DevEmailLogin />}
    </main>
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
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-dashed p-3 text-sm">
      <p className="font-semibold">개발용 이메일 로그인</p>
      <input name="email" type="email" required placeholder="user@local.test" className="rounded border px-2 py-1" />
      <input name="password" type="password" required placeholder="password123" className="rounded border px-2 py-1" />
      <button type="submit" disabled={pending} className="rounded border py-1 disabled:opacity-50">
        이메일로 로그인
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
