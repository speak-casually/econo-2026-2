import type { Session } from '@supabase/supabase-js'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, type InitialEntry } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AuthContext, type AuthState } from '../auth/auth'
import { LANDING_FINALE, LANDING_HERO, LANDING_OVERVIEW, LANDING_STEPS, SIGNING_OUT_STATE } from '../features/landing/steps'
import invitePageSource from './InvitePage.tsx?raw'
import { LANDING_LOGIN_HREF, LandingPage, landingLoginHref, landingRedirect } from './LandingPage'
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

test('signed-out visitors see the hero, overview summary, all four storybook chapters, finale, and login CTAs', () => {
  const html = renderLanding()
  expect(html).toContain('class="landing-hero"')
  expect(html).toContain('class="landing-copy"')
  expect(html).toContain(LANDING_HERO.eyebrow)
  for (const line of LANDING_HERO.headline) expect(html).toContain(line)
  expect(html).toContain(LANDING_HERO.description)
  expect(html).toContain(LANDING_HERO.scrollLabel)
  for (const item of LANDING_OVERVIEW) {
    expect(html).toContain(item.title)
    expect(html).toContain(item.text)
  }
  for (const step of LANDING_STEPS) {
    expect(html).toContain(step.seal)
    expect(html).toContain(step.label)
    expect(html).toContain(step.title)
    expect(html).toContain(step.text)
    for (const tag of step.highlights) expect(html).toContain(tag)
  }
  expect(html).toContain(LANDING_FINALE.title)
  expect(html).toContain(LANDING_FINALE.ctaLabel)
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

test('invite returnTo flows through landing CTAs and signed-in redirects safely, while rejecting external URLs', () => {
  const inviteReturn = '/g/abc123?join=1'
  const expectedLoginHref = `/login?returnTo=${encodeURIComponent(inviteReturn)}`

  expect(landingLoginHref(null)).toBe(LANDING_LOGIN_HREF)
  expect(landingLoginHref('/')).toBe(LANDING_LOGIN_HREF)
  expect(landingLoginHref('https://evil.example/phish')).toBe(LANDING_LOGIN_HREF)
  expect(landingLoginHref(inviteReturn)).toBe(expectedLoginHref)

  expect(landingRedirect({ session: fakeSession, profile: fakeProfile, returnTo: inviteReturn })).toBe(inviteReturn)
  expect(landingRedirect({ session: fakeSession, profile: null, returnTo: inviteReturn })).toBe(
    `/profile/setup?returnTo=${encodeURIComponent(inviteReturn)}`,
  )

  const html = renderLanding({}, [`/?returnTo=${encodeURIComponent(inviteReturn)}`])
  expect(html).toContain(`href="${expectedLoginHref}"`)
  expect(invitePageSource).toContain('navigate(`/?returnTo=${encodeURIComponent(`/g/${code}?join=1`)}`')
})
