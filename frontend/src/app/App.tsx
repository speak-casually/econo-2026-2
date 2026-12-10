import type { ReactNode } from 'react'
import type { Params, RouteObject } from 'react-router'
import { RequireAuth, RequireProfile } from '../auth/guards'
import { AuthCallbackPage } from '../pages/AuthCallbackPage'
import { CardEditorPage } from '../pages/CardEditorPage'
import { CardListPage } from '../pages/CardListPage'
import { CardViewPage } from '../pages/CardViewPage'
import { GiftEditorPage } from '../pages/GiftEditorPage'
import { GroupCreatePage } from '../pages/GroupCreatePage'
import { GroupHomePage, HousePage } from '../pages/GroupHomePage'
import { HomePage } from '../pages/HomePage'
import { InvitePage } from '../pages/InvitePage'
import { KakaoConsentCallbackPage } from '../pages/KakaoConsentCallbackPage'
import { LoginPage } from '../pages/LoginPage'
import { MyPage } from '../pages/MyPage'
import { OpenPage } from '../pages/OpenPage'
import { ProfileSetupPage } from '../pages/ProfileSetupPage'
import { Layout } from './Layout'
import { CarolCreditsPage, NotFound, Placeholder } from './pages'

// public: anyone. auth: signed in. profile: signed in with a profile.
type Access = 'public' | 'auth' | 'profile'

const guard: Record<Access, (element: ReactNode) => ReactNode> = {
  public: (element) => element,
  auth: (element) => <RequireAuth>{element}</RequireAuth>,
  profile: (element) => <RequireProfile>{element}</RequireProfile>,
}

// Where the header's back button leads: the screen above, not browser history, so a page opened from a shared
// link still has a way into the app. Screens without one are the home and the sign-in steps.
export type Up = (params: Params, search: URLSearchParams) => string

const group = (p: Params) => `/groups/${p.groupId}`
// The recipient's house when ?to= names one, where saving the box lands too. Encoded so ?to=../.. stays in the group.
const recipientHouse: Up = (p, q) => {
  const to = q.get('to')
  return to ? `${group(p)}/members/${encodeURIComponent(to)}` : group(p)
}

// Every route from frontend/spec/README.md; each FE task swaps its placeholder for the real screen.
const screens: { path: string; access: Access; element: ReactNode; up?: Up }[] = [
  { path: '/', access: 'public', element: <HomePage /> },
  { path: '/login', access: 'public', element: <LoginPage />, up: () => '/' },
  { path: '/auth/callback', access: 'public', element: <AuthCallbackPage /> },
  { path: '/auth/kakao-consent', access: 'auth', element: <KakaoConsentCallbackPage /> },
  { path: '/profile/setup', access: 'auth', element: <ProfileSetupPage /> },
  { path: '/cards', access: 'public', element: <CardListPage />, up: () => '/' },
  { path: '/cards/new', access: 'profile', element: <CardEditorPage />, up: () => '/' },
  { path: '/cards/:id', access: 'public', element: <CardViewPage />, up: () => '/cards' },
  { path: '/cards/:id/edit', access: 'profile', element: <CardEditorPage />, up: (p) => `/cards/${p.id}` },
  { path: '/groups/new', access: 'profile', element: <GroupCreatePage />, up: () => '/me' },
  { path: '/g/:code', access: 'public', element: <InvitePage />, up: () => '/' },
  { path: '/groups/:groupId', access: 'profile', element: <GroupHomePage />, up: () => '/me' },
  { path: '/groups/:groupId/members/:userId', access: 'profile', element: <HousePage />, up: group },
  { path: '/groups/:groupId/gifts/new', access: 'profile', element: <GiftEditorPage />, up: recipientHouse },
  { path: '/groups/:groupId/gifts/:boxId/edit', access: 'profile', element: <GiftEditorPage />, up: recipientHouse },
  { path: '/groups/:groupId/open', access: 'profile', element: <OpenPage />, up: group },
  { path: '/me', access: 'profile', element: <MyPage />, up: () => '/' },
  { path: '/credits', access: 'public', element: <CarolCreditsPage />, up: () => '/me' },
  { path: '/admin', access: 'profile', element: <Placeholder name="관리 화면" />, up: () => '/' },
]

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      ...screens.map(({ path, access, element, up }) => ({ path, element: guard[access](element), handle: { up } })),
      { path: '*', element: <NotFound />, handle: { up: () => '/' } },
    ],
  },
]
