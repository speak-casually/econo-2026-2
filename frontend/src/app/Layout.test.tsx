import type { Session } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AuthContext } from '../auth/auth'
import { AuthProvider } from '../auth/AuthProvider'
import { CarolProvider } from '../features/carol/CarolProvider'
import { routes } from './App'

const signedIn = ({ children }: { children: ReactNode }) => (
  <AuthContext
    value={{
      session: { user: { id: 'u1' } } as Session,
      profile: { id: 'u1', nickname: 'n', avatarPath: null },
      loading: false,
      error: false,
      refreshProfile: async () => {},
    }}
  >
    {children}
  </AuthContext>
)

const header = (url: string, Auth: (p: { children: ReactNode }) => ReactNode = AuthProvider) =>
  renderToStaticMarkup(
    <Auth>
      <CarolProvider>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: [url] })} />
      </CarolProvider>
    </Auth>,
  ).split('</header>')[0]
// The <a> tag holding aria-label="뒤로", whatever order its attributes come in.
const back = (url: string) => header(url).match(/<a\b(?=[^>]*aria-label="뒤로")[^>]*\bhref="([^"]*)"/)?.[1]
const current = (html: string, label: string) => html.match(new RegExp(`aria-current="([^"]*)"[^>]*>${label}<`))?.[1]

describe('header', () => {
  it('leads back to the screen above, not history', () => {
    expect(back('/')).toBeUndefined()
    expect(back('/cards/c1')).toBe('/cards')
    expect(back('/cards/c1/edit')).toBe('/cards/c1')
    expect(back('/groups/g1')).toBe('/me')
    expect(back('/groups/g1/members/u1')).toBe('/groups/g1')
    expect(back('/groups/g1/gifts/new?to=u1')).toBe('/groups/g1/members/u1')
    expect(back('/groups/g1/gifts/new')).toBe('/groups/g1')
    expect(back('/groups/g1/open')).toBe('/groups/g1')
    expect(back('/nowhere')).toBe('/')
  })

  it('keeps ?to= inside the group', () => {
    expect(back('/groups/g1/gifts/new?to=../../../admin')).toBe('/groups/g1/members/..%2F..%2F..%2Fadmin')
  })

  it('leads cancel on the edit screen where save goes', () => {
    expect(back('/groups/g1/gifts/b1/edit?to=u1')).toBe('/groups/g1/members/u1')
    expect(back('/groups/g1/gifts/b1/edit')).toBe('/groups/g1')
  })

  it('lights the space the screen belongs to', () => {
    expect(current(header('/'), '공개 트리')).toBe('page')
    expect(current(header('/cards'), '공개 트리')).toBe('true')
    expect(current(header('/groups/g1'), '비공개 그룹')).toBe('true')
    expect(header('/me')).not.toContain('aria-current')
    expect(header('/cardsXYZ')).not.toContain('aria-current')
    expect(header('/groups-x')).not.toContain('aria-current')
  })

  it('shows 마이 only when signed in', () => {
    expect(header('/')).not.toContain('>마이<')
    expect(header('/', signedIn)).toMatch(/<a\b[^>]*href="\/me"[^>]*>마이</)
  })
})
