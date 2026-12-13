import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AuthContext, type AuthState } from '../auth/auth'
import { AdminPage } from './AdminPage'

const page = (auth: Partial<AuthState>) =>
  renderToStaticMarkup(
    <AuthContext value={{ session: null, profile: null, loading: false, error: false, refreshProfile: async () => {}, ...auth }}>
      <MemoryRouter initialEntries={['/admin']}>
        <AdminPage />
      </MemoryRouter>
    </AuthContext>,
  )

const session = (role?: string) => ({ user: { id: 'u1', app_metadata: role ? { role } : {} } }) as AuthState['session']

test('a signed-out visitor gets the 404, not a login that reveals the screen', () => {
  expect(page({})).toContain('페이지를 찾을 수 없어요')
})

test('a signed-in visitor who is not an admin gets the 404, with or without a profile', () => {
  expect(page({ session: session() })).toContain('페이지를 찾을 수 없어요')
  expect(page({ session: session(), profile: { id: 'u1', nickname: '루돌프', avatarPath: null } })).toContain('페이지를 찾을 수 없어요')
})

test('until the session is known it waits instead of showing the 404', () => {
  const html = page({ loading: true })
  expect(html).not.toContain('페이지를 찾을 수 없어요')
  expect(html).toContain('불러오는 중')
})

test('an admin with a profile gets the board', () => {
  const html = page({ session: session('admin'), profile: { id: 'u1', nickname: '관리자', avatarPath: null } })
  expect(html).not.toContain('페이지를 찾을 수 없어요')
  expect(html).toContain('>신고<')
})
