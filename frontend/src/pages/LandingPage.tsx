import { Link, Navigate } from 'react-router'
import { SceneHeader } from '../app/pages'
import { postLoginPath, useAuth, type AuthState } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { Art } from '../design/Svg'
import { LANDING_HERO, LANDING_STEPS } from '../features/landing/steps'

export const LANDING_LOGIN_HREF = '/login?returnTo=%2Fgroups'

export function landingRedirect({ session, profile }: Pick<AuthState, 'session' | 'profile'>): string | null {
  return session ? postLoginPath(profile, '/groups') : null
}

export function LandingPage() {
  const { session, profile, loading, error } = useAuth()
  if (loading || error) return <AuthPending />

  const redirectTo = landingRedirect({ session, profile })
  if (redirectTo) return <Navigate to={redirectTo} replace />

  return (
    <div className="landing">
      <div className="landing-scroll">
        <SceneHeader height={270}>
          <div className="hand landing-brand">{LANDING_HERO.brand}</div>
          <div className="pen landing-sub">{LANDING_HERO.subtitle}</div>
          <p className="landing-desc">{LANDING_HERO.description}</p>
        </SceneHeader>

        <ol className="landing-steps">
          {LANDING_STEPS.map((step) => (
            <li key={step.id}>
              <article className="landing-card">
                <span className="landing-badge">{step.badge}</span>
                <h2 className="hand">{step.title}</h2>
                <p>{step.text}</p>
                <div className="landing-art">
                  <Art html={step.art} />
                </div>
              </article>
            </li>
          ))}
        </ol>
      </div>

      <div className="landing-cta">
        <Link to={LANDING_LOGIN_HREF} className="btn primary block">
          {LANDING_HERO.ctaLabel}
        </Link>
      </div>
    </div>
  )
}
