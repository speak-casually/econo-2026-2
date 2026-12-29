import { useEffect, useRef } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { AppBarExtra } from '../app/chrome'
import { SceneHeader } from '../app/pages'
import { postLoginPath, useAuth, type AuthState } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { Art } from '../design/Svg'
import { LANDING_FINALE, LANDING_HERO, LANDING_OVERVIEW, LANDING_STEPS } from '../features/landing/steps'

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
  const rootRef = useRef<HTMLDivElement>(null)
  const guideRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'))
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.setAttribute('data-reveal', 'shown')
          observer.unobserve(entry.target)
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' },
    )

    for (const el of targets) {
      const rect = el.getBoundingClientRect()
      if (rect.top < window.innerHeight * 0.92) {
        el.setAttribute('data-reveal', 'shown')
      } else {
        el.setAttribute('data-reveal', 'hidden')
        observer.observe(el)
      }
    }
    return () => observer.disconnect()
  }, [loading, error, session])

  if (loading || error) return <AuthPending />

  const redirectTo = landingRedirect({ session, profile, signingOut })
  if (redirectTo) return <Navigate to={redirectTo} replace />

  const scrollToGuide = () => {
    guideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="landing" ref={rootRef}>
      <AppBarExtra>
        <Link to={LANDING_LOGIN_HREF} className="btn primary landing-nav-cta">
          {LANDING_HERO.ctaLabel}
        </Link>
      </AppBarExtra>

      <div className="landing-scroll">
        <div className="landing-hero">
          <SceneHeader height={340}>
            <div className="landing-eyebrow">{LANDING_HERO.eyebrow}</div>
            <div className="hand landing-headline">
              <span>{LANDING_HERO.headline[0]}</span>
              <span className="landing-headline-accent">{LANDING_HERO.headline[1]}</span>
            </div>
            <p className="landing-desc">{LANDING_HERO.description}</p>
            <button type="button" className="landing-scrollcue" onClick={scrollToGuide}>
              <span className="landing-mouse" aria-hidden="true">
                <i />
              </span>
              <span>{LANDING_HERO.scrollLabel}</span>
            </button>
          </SceneHeader>
        </div>

        <div className="landing-body" id="landing-guide" ref={guideRef}>
          <section className="landing-overview" aria-label="한눈에 보기" data-reveal="ready">
            <div className="landing-sec-head">
              <span className="landing-sec-kicker">처음이신가요?</span>
              <h2 className="hand">Eveday는 이렇게 즐겨요</h2>
            </div>
            <ul className="landing-bento">
              {LANDING_OVERVIEW.map((item) => (
                <li key={item.num} className="landing-bento-card">
                  <span className="landing-bento-num tnum">{item.num}</span>
                  <h3 className="hand">{item.title}</h3>
                  <p>{item.text}</p>
                </li>
              ))}
            </ul>
          </section>

          <ol className="landing-steps">
            {LANDING_STEPS.map((step) => (
              <li key={step.id} data-reveal="ready">
                <article className="landing-card">
                  <div className="landing-copy">
                    <div className="landing-kicker">
                      <span className="landing-seal hand">{step.seal}</span>
                      <span className="landing-label hand">{step.label}</span>
                    </div>
                    <h2 className="hand">{step.title}</h2>
                    <p>{step.text}</p>
                    <ul className="landing-tags" aria-label="핵심 기능">
                      {step.highlights.map((tag) => (
                        <li key={tag}>{tag}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="landing-art">
                    <Art html={step.art} />
                  </div>
                </article>
              </li>
            ))}
          </ol>

          <section className="landing-finale" data-reveal="ready">
            <span className="landing-sec-kicker">{LANDING_FINALE.eyebrow}</span>
            <h2 className="hand">{LANDING_FINALE.title}</h2>
            <p>{LANDING_FINALE.text}</p>
            <Link to={LANDING_LOGIN_HREF} className="btn primary landing-finale-cta">
              {LANDING_FINALE.ctaLabel}
            </Link>
          </section>
        </div>
      </div>

      <div className="landing-cta">
        <Link to={LANDING_LOGIN_HREF} className="btn primary block">
          {LANDING_HERO.ctaLabel}
        </Link>
      </div>
    </div>
  )
}
