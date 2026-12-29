import type { Session } from '@supabase/supabase-js'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, type InitialEntry } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/auth'
import { LANDING_HERO, LANDING_STEPS, SIGNING_OUT_STATE } from '../features/landing/steps'
import { LANDING_LOGIN_HREF, LandingPage, landingRedirect } from './LandingPage'
import myPageSource from './MyPage.tsx?raw'

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://app.test' })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const fakeSession = { user: { id: 'u1' } } as Session
const fakeProfile = { id: 'u1', nickname: '민수', avatarPath: null }

const renderLanding = (over: Partial<AuthState> = {}, initialEntries: InitialEntry[] = ['/']) =>
  renderToStaticMarkup(
    <AuthContext value={{ session: null, profile: null, loading: false, error: false, refreshProfile: async () => {}, ...over }}>
      <MemoryRouter initialEntries={initialEntries}>
        <LandingPage />
      </MemoryRouter>
    </AuthContext>,
  )

test('landingRedirect sends signed-in users to /groups or /profile/setup, and keeps signed-out users on landing', () => {
  expect(landingRedirect({ session: null, profile: null })).toBeNull()
  expect(landingRedirect({ session: fakeSession, profile: fakeProfile })).toBe('/groups')
  expect(landingRedirect({ session: fakeSession, profile: null })).toBe('/profile/setup?returnTo=%2Fgroups')
})

test('signed-out visitors see the hero, all four storybook cards, and the login CTA link', () => {
  const html = renderLanding()
  expect(html).toContain('class="landing-hero"')
  expect(html).toContain('class="landing-copy"')
  expect(html).toContain(LANDING_HERO.brand)
  expect(html).toContain(LANDING_HERO.subtitle)
  expect(html).toContain(LANDING_HERO.description)
  for (const step of LANDING_STEPS) {
    expect(html).toContain(step.seal)
    expect(html).toContain(step.label)
    expect(html).toContain(step.title)
    expect(html).toContain(step.text)
  }
  expect(html).toContain(`href="${LANDING_LOGIN_HREF}"`)
  expect(html).toContain(LANDING_HERO.ctaLabel)
})

test('loading and auth-error states render AuthPending instead of flashing landing copy', () => {
  const loadingHtml = renderLanding({ loading: true })
  expect(loadingHtml).toContain('불러오는 중…')
  expect(loadingHtml).not.toContain(LANDING_HERO.ctaLabel)

  const errorHtml = renderLanding({ error: true })
  expect(errorHtml).toContain('정보를 불러오지 못했어요')
  expect(errorHtml).not.toContain(LANDING_HERO.ctaLabel)
})

test('signed-in users do not render landing markup while redirecting', () => {
  expect(renderLanding({ session: fakeSession, profile: fakeProfile })).toBe('')
})

test('logout navigation to / skips the signed-in redirect so sign-out lands on the landing page', () => {
  expect(landingRedirect({ session: fakeSession, profile: fakeProfile, signingOut: true })).toBeNull()
  const html = renderLanding(
    { session: fakeSession, profile: fakeProfile },
    [{ pathname: '/', state: SIGNING_OUT_STATE }],
  )
  expect(html).toContain(LANDING_HERO.ctaLabel)
  expect(myPageSource).toContain("navigate('/', { replace: true, flushSync: true, state: SIGNING_OUT_STATE })")
})
