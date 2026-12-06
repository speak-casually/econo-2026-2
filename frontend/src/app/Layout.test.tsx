import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { CarolProvider } from '../features/carol/CarolProvider'
import { routes } from './App'

const header = (url: string) =>
  renderToStaticMarkup(
    <AuthProvider>
      <CarolProvider>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: [url] })} />
      </CarolProvider>
    </AuthProvider>,
  ).split('</header>')[0]
const back = (url: string) => header(url).match(/aria-label="뒤로"[^>]*href="([^"]*)"/)?.[1]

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
  })

  it('lights the space the screen belongs to', () => {
    expect(header('/cards')).toMatch(/aria-current="page"[^>]*>공개 트리/)
    expect(header('/groups/g1')).toMatch(/aria-current="page"[^>]*>비공개 그룹/)
    expect(header('/me')).not.toContain('aria-current')
  })
})
