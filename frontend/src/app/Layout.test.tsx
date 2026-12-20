import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test } from 'vitest'
import { AuthContext } from '../auth/auth'
import { CarolContext } from '../features/carol/carol'
import { Layout } from './Layout'

const noop = () => {}

const headings = (path: string) => {
  const html = renderToStaticMarkup(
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
  return [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((m) => m[1])
}

test("the app bar title is the screen's h1", () => {
  expect(headings('/cards')).toEqual(['전체 카드'])
  expect(headings('/')).toEqual(['Eveday'])
})

test('a screen with no bar title gets no empty h1 from the bar, so its own h1 is the only one', () => {
  expect(headings('/no-such-page')).toEqual([])
  expect(headings('/auth/callback')).toEqual([])
})

test('the evening scene forest renders as a lazy image instead of an inline svg', () => {
  const html = renderToStaticMarkup(
    <AuthContext value={{ session: null, profile: null, loading: false, error: false, refreshProfile: async () => {} }}>
      <CarolContext value={{ on: false, playing: false, toggle: noop, pauseFor: noop, resume: noop }}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="*" element={null} />
            </Route>
          </Routes>
        </MemoryRouter>
      </CarolContext>
    </AuthContext>,
  )
  expect(html).toMatch(/<img[^>]*class="forest"[^>]*loading="lazy"/)
  expect(html).not.toMatch(/<svg[^>]*class="forest"/)
})
