import { useAuth } from './auth'

// Shown wherever a screen waits on auth (loading or error) before it can decide what to render.
export function AuthPending() {
  const { error, refreshProfile } = useAuth()
  return (
    <main className="flex min-h-[60svh] flex-col items-center justify-center gap-4 p-6">
      {error ? (
        <>
          <p role="alert">정보를 불러오지 못했어요</p>
          <button type="button" onClick={refreshProfile} className="rounded-lg border px-4 py-2">
            다시 시도
          </button>
        </>
      ) : (
        <div role="status" className="flex flex-col items-center gap-3 text-sm text-gray-500">
          <span className="size-6 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
          불러오는 중…
        </div>
      )}
    </main>
  )
}
