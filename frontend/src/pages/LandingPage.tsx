import { Link, Navigate, useLocation } from 'react-router'
import { AppBarExtra } from '../app/chrome'
import { SceneHeader } from '../app/pages'
import { postLoginPath, useAuth, type AuthState } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { Art } from '../design/Svg'
import { LANDING_HERO, LANDING_STEPS } from '../features/landing/steps'

export const LANDING_LOGIN_HREF = '/login?returnTo=%2Fgroups'

export function landingRedirect({
  session,
  profile,
  signingOut = false,
}: Pick<AuthState, 'session' | 'profile'> & { signingOut?: boolean }): string | null {
  if (signingOut) return null
  return session ? postLoginPath(profile, '/groups') : null
}

export function LandingPage() {
  const { session, profile, loading, error } = useAuth()
  const { state } = useLocation()
  const signingOut = Boolean((state as { signingOut?: unknown } | null)?.signingOut)
  if (loading || error) return <AuthPending />

  const redirectTo = landingRedirect({ session, profile, signingOut })
  if (redirectTo) return <Navigate to={redirectTo} replace />

  return (
    <div className="landing">
      <AppBarExtra>
        <Link to={LANDING_LOGIN_HREF} className="btn primary landing-nav-cta">
          {LANDING_HERO.ctaLabel}
        </Link>
      </AppBarExtra>
      <div className="landing-scroll">
        <div className="landing-hero">
          <SceneHeader height={270}>
            <div className="hand landing-brand">{LANDING_HERO.brand}</div>
            <div className="pen landing-sub">{LANDING_HERO.subtitle}</div>
            <p className="landing-desc">{LANDING_HERO.description}</p>
          </SceneHeader>
        </div>

        <ol className="landing-steps">
          {LANDING_STEPS.map((step) => (
            <li key={step.id}>
              <article className="landing-card">
                <div className="landing-copy">
                  <div className="landing-kicker">
                    <span className="landing-seal hand">{step.seal}</span>
                    <span className="landing-label hand">{step.label}</span>
                  </div>
                  <h2 className="hand">{step.title}</h2>
                  <p>{step.text}</p>
                </div>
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
