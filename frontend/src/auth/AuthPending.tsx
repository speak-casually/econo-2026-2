import type { ReactNode } from 'react'
import { useAuth } from './auth'

const ARMS = [0, 60, 120]

// The crayon snowflake of the waiting screens. It turns while something is in progress.
function Flake({ spinning }: { spinning: boolean }) {
  return (
    <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true" className={spinning ? 'motion-safe:[animation:flake-spin_6s_linear_infinite]' : undefined}>
      <style>{'@keyframes flake-spin{to{transform:rotate(360deg)}}'}</style>
      <g filter="url(#crayon)" stroke="#eef3f8" strokeWidth="4" strokeLinecap="round" fill="none" transform="translate(40 40)">
        {ARMS.map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M0 -30V30M-8 -22L0 -15L8 -22M-8 22L0 15L8 22" />
          </g>
        ))}
      </g>
    </svg>
  )
}

// A whole screen that only waits or reports: the snowflake with a few lines under it, centred.
export function WaitView({ spinning = false, children }: { spinning?: boolean; children: ReactNode }) {
  return (
    <div className="pad" style={{ minHeight: '100%', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 10, textAlign: 'center' }}>
      <Flake spinning={spinning} />
      {children}
    </div>
  )
}

// Shown wherever a screen waits on auth (loading or error) before it can decide what to render.
export function AuthPending() {
  const { error, refreshProfile } = useAuth()
  if (error)
    return (
      <WaitView>
        <div className="hand" style={{ fontSize: 28 }} role="alert">
          정보를 불러오지 못했어요
        </div>
        <p className="muted">
          네트워크를 확인하고 다시 시도해 주세요
        </p>
        <button type="button" className="btn primary block" onClick={refreshProfile} style={{ marginTop: 8 }}>
          다시 시도
        </button>
      </WaitView>
    )
  return (
    <WaitView spinning>
      <div className="hand" style={{ fontSize: 28 }} role="status">
        불러오는 중…
      </div>
      <p className="muted">
        로그인 정보를 확인하고 있어요
      </p>
    </WaitView>
  )
}
