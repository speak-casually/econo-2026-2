# Eveday (toss/main) Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the `toss/main`-only vertical-scroll minwha storybook landing page at `/` so first-time logged-out users understand Eveday (group-chosen opening dates, in-house pine tree cards & group comments, gift pouches & manito) and tap a sticky 「로그인하기」 CTA to reach `/login`.

**Architecture:** Extract landing hero copy, 4-step storybook copy, and minwha SVG artwork into a pure module (`frontend/src/features/landing/steps.ts`) reusing `guide/seollal.ts` painted SVG style (`viewBox="0 10 300 222"`, `filter="url(#crayon)"`). Render it in `frontend/src/pages/LandingPage.tsx` with `SceneHeader` and a flex-pinned bottom CTA bar (`.landing` / `.landing-scroll` / `.landing-cta`, matching the proven `.chat` layout in `snow.css`), routing `/` directly to `<LandingPage />` while hiding the bottom tab bar and `?` guide button on `/` via `chrome.ts`.

**Tech Stack:** React 19, React Router 7 (`react-router`), TypeScript, Vite 8 (`--mode toss`), Vitest (`renderToStaticMarkup` in Node environment), CSS (`snow.css`, `light.css`).

**Spec:** `docs/superpowers/specs/2026-12-29-toss-landing-page-design.md`

## Global Constraints

- **Branch policy (`docs/ops/toss.md`)**: Work only on `feat/toss-landing` branched from `toss/main` in `.claude/worktrees/toss-landing`; never merge into `develop` or `main`.
- **Scope boundary**: Do NOT delete or modify `HomePage.tsx`, `CardListPage.tsx`, `Card*` routes, `/g/:code` (`InvitePage.tsx`), or `LoginPage.tsx` copy.
- **No fixed holiday or global D-day copy**: Never include `"설날"`, `"크리스마스"`, `"모두의 소나무"`, `"공개 트리"`, or `fetchAppConfig()` / `openAt` D-day in the landing page.
- **`toss-theme.ts` safe vocabulary**: Write landing copy using `소나무`, `복주머니`, `붓` directly — avoid raw `트리`, `선물 상자`, `상자`, `크레파스` so `--mode toss` text replacement does not alter copy unexpectedly.
- **Visual tokens**: Follow `light.css` hanji/minwha tokens (`--page`, `--card`, `--accent`, `--ink`, `--ink-2`, `--line`, `--hand`, `--pen`) and existing `.shell` / `.btn.primary` primitives without adding new npm packages or PNG assets.
- **Toss review rules**: No auto-opening modal/sheet on entry; no duplicate back button.

## Review Focus

1. **Signed-in user without profile on `/`** — `landingRedirect` must send them to `/profile/setup?returnTo=%2Fgroups` (not `/groups` or back to `/`) so onboarding completes cleanly. (Pinned in Task 2)
2. **Auth loading or auth error on `/`** — `LandingPage` must show `AuthPending` (spinner or retry button) instead of flashing landing copy to a returning user or swallowing errors. (Pinned in Task 2)
3. **Accidental holiday/removed-feature/reworded copy** — Hero and step strings must exclude `설날`, `크리스마스`, `모두의 소나무`, `공개 트리`, `상자`, `트리`, `크레파스`, and include `개봉일`, `소나무`, `댓글`, `복주머니`, `마니또`. (Pinned in Task 1)
4. **Bottom tab bar or `?` guide button leaking onto `/`** — `chromeFor('/')` must return `tab: null` and `hideGuide: true`, and `Layout` must omit both `<nav className="tabbar">` and `이용 가이드` button on `/` while keeping `<h1>Eveday</h1>` and keeping `GuideButton` visible on other routes. (Pinned in Task 3)
5. **CTA link target & Toss production bundle** — 「로그인하기」 must link to `/login?returnTo=%2Fgroups` (encoded query) and `npm run build` / `vite build --mode toss` must succeed with zero TypeScript, lint, or bundler errors. (Pinned in Task 2 & Task 3)

---

### Task 1: Landing Copy & Minwha Storybook Artwork

**Files:**
- Create: `frontend/src/features/landing/steps.ts`
- Test: `frontend/src/features/landing/steps.test.ts`

**Interfaces:**
- Consumes: `delivery`, `opening` from `frontend/src/features/guide/seollal.ts` (each is a `<svg aria-hidden="true" viewBox="0 10 300 222" ...>` string painted with `filter="url(#crayon)"`).
- Produces:
  - `export type LandingStep = { id: 'village' | 'house-cards' | 'pouches' | 'opening'; badge: string; title: string; text: string; art: string }`
  - `export const LANDING_HERO: { brand: string; subtitle: string; description: string; ctaLabel: string }`
  - `export const LANDING_STEPS: readonly LandingStep[]` (exactly 4 steps in order)

- [ ] **Step 1: Write the failing test in `frontend/src/features/landing/steps.test.ts`**

```ts
import { expect, test } from 'vitest'
import { LANDING_HERO, LANDING_STEPS } from './steps'

test('defines the four storybook steps in order with valid minwha SVG markup', () => {
  expect(LANDING_STEPS.map((s) => s.id)).toEqual(['village', 'house-cards', 'pouches', 'opening'])
  for (const step of LANDING_STEPS) {
    expect(step.badge).toMatch(/^STEP [1-4] · /)
    expect(step.title.length).toBeGreaterThan(0)
    expect(step.text.length).toBeGreaterThan(0)
    expect(step.art).toMatch(/^<svg aria-hidden="true" viewBox="0 10 300 222"/)
    expect(step.art).toContain('filter="url(#crayon)"')
    expect(step.art.endsWith('</svg>')).toBe(true)
  }
})

test('hero and step copy match the group-opening and in-house card model without fixed holiday or auto-reworded terms', () => {
  expect(LANDING_HERO).toEqual({
    brand: 'Eveday',
    subtitle: '우리가 정한 날, 함께 여는 복주머니',
    description: '친구들과 마을을 만들고, 집 안에서 카드를 나누며 그날을 기다려요',
    ctaLabel: '로그인하기',
  })

  const allCopy = [
    LANDING_HERO.subtitle,
    LANDING_HERO.description,
    ...LANDING_STEPS.flatMap((s) => [s.badge, s.title, s.text]),
  ].join('\n')

  for (const required of ['개봉일', '소나무', '카드', '댓글', '복주머니', '마니또']) {
    expect(allCopy).toContain(required)
  }
  for (const forbidden of ['설날', '크리스마스', '모두의 소나무', '공개 트리', '상자', '트리', '크레파스']) {
    expect(allCopy).not.toContain(forbidden)
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend/`): `npx vitest run src/features/landing/steps.test.ts`
Expected: FAIL because `./steps` does not exist.

- [ ] **Step 3: Implement `frontend/src/features/landing/steps.ts`**

Create `frontend/src/features/landing/steps.ts` exporting `LandingStep`, `LANDING_HERO`, and `LANDING_STEPS`:
- `LANDING_HERO`: exact strings pinned by Step 1.
- `LANDING_STEPS` (4 entries):
  1. `id: 'village'`, `badge: 'STEP 1 · 마을 만들기'`, `title: '그룹장이 개봉일을 직접 정해요'`, `text: '친구들끼리만 모이는 비공개 마을을 만들고 초대 링크로 모여요. 다 같이 열어볼 날도 원하는 날짜로 정할 수 있어요.'`, `art`: custom minwha SVG (`<svg aria-hidden="true" viewBox="0 10 300 222" xmlns="http://www.w3.org/2000/svg"><g filter="url(#crayon)">...</g></svg>`) depicting two hanok houses side by side with a red/gold calendar seal above them in the `guide/seollal.ts` palette (`#2f2924`, `#b3392d`, `#d6a03a`, `#5d8268`, `#5f7488`, `#4a423b`, `#fbf5e7`).
  2. `id: 'house-cards'`, `badge: 'STEP 2 · 집 안 소나무 & 댓글'`, `title: '친구 집에 들러 카드 보고 댓글 남겨요'`, `text: '마을 안 친구의 집에 들어가 소나무에 걸린 카드를 구경하고, 그룹 멤버끼리 댓글을 달며 개봉 전부터 소통해요.'`, `art`: custom minwha SVG (`viewBox="0 10 300 222"`, `filter="url(#crayon)"`) depicting an indoor pine tree with hanging hanji cards and two friendly speech bubbles beside it in the same palette.
  3. `id: 'pouches'`, `badge: 'STEP 3 · 복주머니 & 마니또'`, `title: '집 앞에 비밀 복주머니를 놓아요'`, `text: '편지·사진·노래를 담아 붓과 스티커로 꾸며 보내요. 마감 뒤 추첨으로 배정되는 마니또 복주머니도 준비할 수 있어요.'`, `art: delivery` (imported from `../guide/seollal`).
  4. `id: 'opening'`, `badge: 'STEP 4 · 함께 열기'`, `title: '정한 개봉일에 다 같이 열어요'`, `text: '개봉 전까지는 누가 보냈는지 비밀이에요. 우리가 정한 날이 오면 복주머니를 열어보고 감사 답장을 나눠요.'`, `art: opening` (imported from `../guide/seollal`).

- [ ] **Step 4: Run test to verify it passes**

Run (in `frontend/`): `npx vitest run src/features/landing/steps.test.ts`
Expected: PASS (2 tests passed).

- [ ] **Step 5: Commit Task 1**

```bash
git add frontend/src/features/landing/steps.ts frontend/src/features/landing/steps.test.ts
git commit -m "feat(fe): 토스 랜딩 페이지 4단계 문구와 민화 일러스트 추가"
```

---

### Task 2: Landing Page Component & Auth Routing Behavior

**Files:**
- Create: `frontend/src/pages/LandingPage.tsx`
- Test: `frontend/src/pages/LandingPage.test.tsx`

**Interfaces:**
- Consumes:
  - `LANDING_HERO`, `LANDING_STEPS` from `../features/landing/steps`
  - `postLoginPath`, `useAuth`, `type AuthState` from `../auth/auth`
  - `AuthPending` from `../auth/AuthPending`
  - `SceneHeader` from `../app/pages`
  - `Art` from `../design/Svg`
- Produces:
  - `export const LANDING_LOGIN_HREF = '/login?returnTo=%2Fgroups'`
  - `export function landingRedirect(auth: Pick<AuthState, 'session' | 'profile'>): string | null`
  - `export function LandingPage(): JSX.Element`

- [ ] **Step 1: Write the failing test in `frontend/src/pages/LandingPage.test.tsx`**

```tsx
import type { Session } from '@supabase/supabase-js'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AuthContext, type AuthState } from '../auth/auth'
import { LANDING_HERO, LANDING_STEPS } from '../features/landing/steps'
import { LANDING_LOGIN_HREF, LandingPage, landingRedirect } from './LandingPage'

const fakeSession = { user: { id: 'u1' } } as Session
const fakeProfile = { id: 'u1', nickname: '민수', avatarPath: null }

const renderLanding = (over: Partial<AuthState> = {}) =>
  renderToStaticMarkup(
    <AuthContext value={{ session: null, profile: null, loading: false, error: false, refreshProfile: async () => {}, ...over }}>
      <MemoryRouter initialEntries={['/']}>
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
  expect(html).toContain(LANDING_HERO.brand)
  expect(html).toContain(LANDING_HERO.subtitle)
  expect(html).toContain(LANDING_HERO.description)
  for (const step of LANDING_STEPS) {
    expect(html).toContain(step.badge)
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
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend/`): `npx vitest run src/pages/LandingPage.test.tsx`
Expected: FAIL because `./LandingPage` does not exist.

- [ ] **Step 3: Implement `frontend/src/pages/LandingPage.tsx`**

Implement `LANDING_LOGIN_HREF`, `landingRedirect`, and `LandingPage` in `frontend/src/pages/LandingPage.tsx`:
- `landingRedirect({ session, profile })`: returns `session ? postLoginPath(profile, '/groups') : null`.
- `LandingPage()`:
  - Reads `{ session, profile, loading, error } = useAuth()`.
  - If `loading || error`: returns `<AuthPending />`.
  - Computes `target = landingRedirect({ session, profile })`; if `target`: returns `<Navigate to={target} replace />`.
  - Renders `<div className="landing">` with:
    - `<div className="landing-scroll">` containing:
      - `<SceneHeader height={270}>` with brand (`className="hand"`), subtitle (`className="pen"`), and short description (`className="landing-desc"`).
      - `<ol className="landing-steps">` mapping `LANDING_STEPS` into `<li key={step.id}><article className="landing-card">` with `<span className="landing-badge">{step.badge}</span>`, `<h2 className="hand">{step.title}</h2>`, `<p>{step.text}</p>`, and `<div className="landing-art"><Art html={step.art} /></div>`.
    - `<div className="landing-cta">` containing `<Link to={LANDING_LOGIN_HREF} className="btn primary block">{LANDING_HERO.ctaLabel}</Link>`.

- [ ] **Step 4: Run test to verify it passes**

Run (in `frontend/`): `npx vitest run src/pages/LandingPage.test.tsx`
Expected: PASS (4 tests passed).

- [ ] **Step 5: Commit Task 2**

```bash
git add frontend/src/pages/LandingPage.tsx frontend/src/pages/LandingPage.test.tsx
git commit -m "feat(fe): 토스 랜딩 페이지 컴포넌트 구현"
```

---

### Task 3: Route, Chrome, Layout Wiring & Minwha Landing Styles

**Files:**
- Modify: `frontend/src/app/chrome.ts:12-17`
- Modify: `frontend/src/app/Layout.tsx:68-72`
- Modify: `frontend/src/app/App.tsx:13-39`
- Modify: `frontend/src/design/snow.css` (append landing section at bottom)
- Modify: `frontend/src/design/light.css` (append light-theme polish for `.landing` cards & hero text)
- Test: `frontend/src/app/chrome.test.ts`
- Test: `frontend/src/app/Layout.test.tsx`

**Interfaces:**
- Consumes: `LandingPage` from `../pages/LandingPage`
- Produces:
  - `Chrome` gains `hideGuide?: true`
  - `CHROME['/']` becomes `{ title: 'Eveday', tab: null, hideGuide: true }`
  - `App.tsx` route `'/'` renders `<LandingPage />`

- [ ] **Step 1: Add failing tests in `frontend/src/app/chrome.test.ts` and `frontend/src/app/Layout.test.tsx`**

In `frontend/src/app/chrome.test.ts`:
- Add `'/'` to the `'the tab bar is hidden where a screen is a task of its own'` list, and add:
```ts
test('the landing screen hides both the tab bar and the guide button', () => {
  expect(chromeFor('/')).toEqual({ title: 'Eveday', tab: null, hideGuide: true, back: undefined })
  expect(chromeFor('/groups').hideGuide).toBeUndefined()
})
```

In `frontend/src/app/Layout.test.tsx`, add a helper `renderLayout(path)` and test:
```tsx
test('the landing route hides the bottom tab bar and the guide button, while other routes keep the guide button', () => {
  const landing = renderLayout('/')
  expect(landing).not.toContain('aria-label="하단 탭"')
  expect(landing).not.toContain('aria-label="이용 가이드"')

  const cards = renderLayout('/cards')
  expect(cards).toContain('aria-label="하단 탭"')
  expect(cards).toContain('aria-label="이용 가이드"')
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run (in `frontend/`): `npx vitest run src/app/chrome.test.ts src/app/Layout.test.tsx`
Expected: FAIL because `CHROME['/']` currently has `tab: 'home'` and no `hideGuide: true`, and `Layout` renders `<GuideButton />` on `/`.

- [ ] **Step 3: Wire `chrome.ts`, `Layout.tsx`, `App.tsx`, and add landing styles in `snow.css` & `light.css`**

1. `frontend/src/app/chrome.ts`:
   - Add `hideGuide?: true` to `export type Chrome`.
   - Set `'/': { title: 'Eveday', tab: null, hideGuide: true }`.
2. `frontend/src/app/Layout.tsx`:
   - Guard `<GuideButton />` with `{!chrome.hideGuide && <GuideButton />}`.
3. `frontend/src/app/App.tsx`:
   - Replace `HomePage` import with `import { LandingPage } from '../pages/LandingPage'` and set `{ path: '/', access: 'public', element: <LandingPage /> }`. (Do NOT delete `frontend/src/pages/HomePage.tsx`.)
4. `frontend/src/design/snow.css`:
   - Add `.landing` flex-column container (`display: flex; flex-direction: column; height: 100%;`), `.landing-scroll` (`flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin;`), `.landing-desc`, `.landing-steps` (reset `<ol>` list style, grid with `gap: 14px`, `padding: 16px 16px 24px`), `.landing-card` (`background: var(--card); border: 1px solid var(--line); border-radius: 20px; padding: 18px 16px 16px;`), `.landing-badge` (accent-tinted pill), `.landing-art` (`margin-top: 14px; border-radius: 16px; overflow: hidden; border: 1px solid var(--line); background: linear-gradient(180deg, var(--soft) 0%, var(--page) 100%);` with `svg { display: block; width: 100%; height: auto; }`), and `.landing-cta` (`flex: none; padding: 12px 16px max(16px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: rgb(var(--veil-3) / .96);` with `.btn { height: 52px; }`).
   - Add `@media (min-width: 960px) and (min-height: 600px)` rule for `main.view > .landing` matching `.chat` (`flex: 1; height: auto; min-height: 0; width: min(520px, 100%); margin: 0 auto; overflow: hidden; background: var(--page); border: 1px solid var(--line-strong); border-radius: 28px; box-shadow: 0 30px 80px -30px rgb(0 0 0 / .45);`).
5. `frontend/src/design/light.css`:
   - Add light-theme elevation & warm hanji art backdrop for `.landing-card`, `.landing-art`, and desktop `main.view > .landing` shadow matching `[data-theme="light"] .shell` (keeping `light.css`'s existing `.treehero` dark ink contrast rule over the red sun intact).

- [ ] **Step 4: Run full frontend test suite, typecheck, lint, and Toss Vite build**

Run (in `frontend/`):
```bash
npm run typecheck && npm run lint && npm test && npx vite build --mode toss --outDir dist-toss
```
Expected:
- `tsc -b`: exits 0 with no errors.
- `oxlint`: exits 0 with no errors/warnings.
- `vitest run`: all test files pass (including new `steps.test.ts`, `LandingPage.test.tsx`, updated `chrome.test.ts`, `Layout.test.tsx`).
- `vite build --mode toss --outDir dist-toss`: succeeds cleanly (remove `dist-toss` afterwards if untracked, or confirm `.gitignore` ignores it — `frontend/.gitignore` already ignores `dist-toss`).

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend/src/app/chrome.ts frontend/src/app/chrome.test.ts frontend/src/app/Layout.tsx frontend/src/app/Layout.test.tsx frontend/src/app/App.tsx frontend/src/design/snow.css frontend/src/design/light.css
git commit -m "feat(fe): / 경로에 토스 랜딩 페이지 연결 및 스타일 적용"
```
