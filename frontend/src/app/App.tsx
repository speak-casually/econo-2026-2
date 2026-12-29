import type { ReactNode } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { RequireAuth, RequireProfile } from '../auth/guards'
import { AdminPage } from '../pages/AdminPage'
import { AuthCallbackPage } from '../pages/AuthCallbackPage'
import { CardEditorPage } from '../pages/CardEditorPage'
import { CardViewPage } from '../pages/CardViewPage'
import { ContactSetupPage } from '../pages/ContactSetupPage'
import { GiftEditorPage } from '../pages/GiftEditorPage'
import { GroupCreatePage } from '../pages/GroupCreatePage'
import { GroupHomePage, GroupsPage, HousePage } from '../pages/GroupHomePage'
import { InquiryPage } from '../pages/InquiryPage'
import { InvitePage } from '../pages/InvitePage'
import { LandingPage } from '../pages/LandingPage'
import { LoginPage } from '../pages/LoginPage'
import { MyPage } from '../pages/MyPage'
import { OpenPage } from '../pages/OpenPage'
import { ProfileSetupPage } from '../pages/ProfileSetupPage'
import { TOSS } from '../lib/toss'
import type { RoutePattern } from './chrome'
import { Layout } from './Layout'
import { CarolCreditsPage, NotFound } from './pages'

// public: anyone. auth: signed in. profile: signed in with a profile.
type Access = 'public' | 'auth' | 'profile'

const guard: Record<Access, (element: ReactNode) => ReactNode> = {
  public: (element) => element,
  auth: (element) => <RequireAuth>{element}</RequireAuth>,
  profile: (element) => <RequireProfile>{element}</RequireProfile>,
}

// Every route from frontend/spec/README.md; each FE task swaps its placeholder for the real screen.
// A path needs an entry in chrome.ts (its app bar and tab), or this does not compile.
type Screen = { path: Exclude<RoutePattern, '*'>; access: Access; element: ReactNode }
const screens: Screen[] = [
  { path: '/', access: 'public', element: <LandingPage /> },
  { path: '/login', access: 'public', element: <LoginPage /> },
  { path: '/profile/setup', access: 'auth', element: <ProfileSetupPage /> },
  { path: '/cards/:id', access: 'profile', element: <CardViewPage /> },
  { path: '/cards/:id/edit', access: 'profile', element: <CardEditorPage /> },
  { path: '/groups', access: 'profile', element: <GroupsPage /> },
  { path: '/groups/new', access: 'profile', element: <GroupCreatePage /> },
  { path: '/g/:code', access: 'public', element: <InvitePage /> },
  { path: '/groups/:groupId', access: 'profile', element: <GroupHomePage /> },
  { path: '/groups/:groupId/members/:userId', access: 'profile', element: <HousePage /> },
  { path: '/groups/:groupId/members/:userId/cards/new', access: 'profile', element: <CardEditorPage /> },
  { path: '/groups/:groupId/gifts/new', access: 'profile', element: <GiftEditorPage /> },
  { path: '/groups/:groupId/gifts/:boxId/edit', access: 'profile', element: <GiftEditorPage /> },
  { path: '/groups/:groupId/open', access: 'profile', element: <OpenPage /> },
  // Each group opens on its own day, so there is no one page of every group's gifts. Old links still arrive here.
  { path: '/open', access: 'profile', element: <Navigate to="/groups" replace /> },
  { path: '/me', access: 'profile', element: <MyPage /> },
  { path: '/inquiry', access: 'profile', element: <InquiryPage /> },
  { path: '/credits', access: 'public', element: <CarolCreditsPage /> },
  // Not in the Toss bundle: the Kakao callback, the contact for texts and mails, and the operators' screen.
  ...(TOSS
    ? []
    : ([
        { path: '/auth/callback', access: 'public', element: <AuthCallbackPage /> },
        { path: '/contact/setup', access: 'auth', element: <ContactSetupPage /> },
        // AdminPage guards itself: anyone but an admin, signed out included, gets the 404.
        { path: '/admin', access: 'public', element: <AdminPage /> },
      ] satisfies Screen[])),
]

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      ...screens.map(({ path, access, element }) => ({ path, element: guard[access](element) })),
      { path: '*', element: <NotFound /> },
    ],
  },
])
