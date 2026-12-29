import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test } from 'vitest'
import { AuthContext } from '../auth/auth'
import { CarolContext } from '../features/carol/carol'
import { Layout } from './Layout'

const noop = () => {}

const render = (path: string) =>
  renderToStaticMarkup(
    <AuthContext value={{ session: null, profile: null, loading: false, error: false, refreshProfile: async () => {} }}>
      <CarolContext value={{ on: false, playing: false, toggle: noop, pauseFor: noop, resume: noop }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="*" element={null} />
            </Route>
          </Routes>
        </MemoryRouter>
      </CarolContext>
    </AuthContext>,
  )

const headings = (path: string) => [...render(path).matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((m) => m[1])

test("the app bar title is the screen's h1", () => {
  expect(headings('/me')).toEqual(['마이페이지'])
  expect(headings('/')).toEqual(['Eveday'])
})

test('a screen with no bar title gets no empty h1 from the bar, so its own h1 is the only one', () => {
  expect(headings('/no-such-page')).toEqual([])
  expect(headings('/auth/callback')).toEqual([])
})

test('the evening scene forest renders as a lazy image instead of an inline svg', () => {
  const html = render('/')
  expect(html).toMatch(/<img[^>]*class="forest"[^>]*loading="lazy"/)
  expect(html).not.toMatch(/<svg[^>]*class="forest"/)
})

test('the landing route hides the bottom tab bar and the guide button, while other routes keep the guide button', () => {
  const landing = render('/')
  expect(landing).not.toContain('aria-label="하단 탭"')
  expect(landing).not.toContain('aria-label="이용 가이드"')

  const me = render('/me')
  expect(me).toContain('aria-label="하단 탭"')
  expect(me).toContain('aria-label="이용 가이드"')
})

test('the tab bar has 그룹 and 마이, and lights the one showing', () => {
  const tabs = (path: string) => [...render(path).matchAll(/<a [^>]*?(aria-current="page")?[^>]*><svg.*?<\/svg><span>(.*?)<\/span><\/a>/g)].map((m) => `${m[2]}${m[0].includes('aria-current') ? '*' : ''}`)
  expect(tabs('/groups/g1')).toEqual(['그룹*', '마이'])
  expect(tabs('/groups/g1/members/u2')).toEqual(['그룹*', '마이'])
  expect(tabs('/cards/c1')).toEqual(['그룹*', '마이'])
  expect(tabs('/me')).toEqual(['그룹', '마이*'])
})
