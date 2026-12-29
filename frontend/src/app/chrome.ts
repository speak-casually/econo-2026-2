import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { generatePath, matchRoutes } from 'react-router'
import { TOSS } from '../lib/toss'

export type Tab = 'groups' | 'me'

// back: the parent route's pattern, filled in with this route's params. backToPrevious: a screen with no one parent
// (opened from more than one place), whose back button returns to the screen it came from and falls back to back
// only when it was opened directly. tab: the lit tab, or null to hide the tab bar. wide: the shell takes the full
// width on a desktop (the admin dashboard).
export type Chrome = { title: string; back?: string; backToPrevious?: true; tab: Tab | null; wide?: boolean; hideGuide?: true }

// The app bar and tab bar of every route in App.tsx, keyed by its path. '*' is the 404 screen.
export const CHROME = {
  '/': { title: 'Eveday', tab: null, hideGuide: true },
  '/login': { title: '로그인', tab: null },
  '/auth/callback': { title: '', tab: null },
  '/contact/setup': { title: '알림 연락처 등록', tab: null },
  '/profile/setup': { title: '프로필 설정', tab: null },
  // Opened from a house or from the my page.
  '/cards/:id': { title: '카드 보기', back: '/', backToPrevious: true, tab: 'groups' },
  '/cards/:id/edit': { title: '카드 수정', back: '/cards/:id', tab: null },
  // Finds which group to open, and is replaced by it.
  '/groups': { title: '그룹', tab: 'groups' },
  // Opened from a group home (the + button or the 내 그룹 sheet) or from the 그룹 tab with no group yet.
  '/groups/new': { title: '그룹 만들기', back: '/', backToPrevious: true, tab: 'groups' },
  '/g/:code': { title: '초대장', tab: null },
  '/groups/:groupId': { title: '그룹', tab: 'groups' },
  '/groups/:groupId/members/:userId': { title: '집', back: '/groups/:groupId', tab: 'groups' },
  '/groups/:groupId/members/:userId/cards/new': { title: '카드 꾸미기', back: '/groups/:groupId/members/:userId', tab: null },
  '/groups/:groupId/gifts/new': { title: '선물상자 꾸미기', back: '/groups/:groupId', tab: null },
  '/groups/:groupId/gifts/:boxId/edit': { title: '선물상자 꾸미기', back: '/groups/:groupId', tab: null },
  '/groups/:groupId/open': { title: '개봉까지', back: '/groups/:groupId', tab: 'groups' },
  '/open': { title: '개봉까지', back: '/', backToPrevious: true, tab: 'groups' },
  '/me': { title: '마이페이지', tab: 'me' },
  // A chat: the message box takes the tab bar's place at the bottom.
  '/inquiry': { title: '문의하기', back: '/me', tab: null },
  '/credits': { title: TOSS ? '개인정보 안내' : '캐롤 출처', back: '/me', tab: 'me' },
  '/admin': { title: '관리', back: '/me', tab: null, wide: true },
  '*': { title: '', tab: null },
} satisfies Record<string, Chrome>

export type RoutePattern = keyof typeof CHROME

const routes = Object.keys(CHROME).map((path) => ({ path }))

// The chrome for an address, with back resolved to a real path. matchRoutes ranks as the router does, so
// /groups/new is the form and not a group called "new".
export function chromeFor(pathname: string): Chrome {
  const match = matchRoutes(routes, pathname)?.[0]
  const chrome: Chrome = CHROME[(match?.route.path ?? '*') as RoutePattern]
  return { ...chrome, back: chrome.back && generatePath(chrome.back, match?.params) }
}

// How a screen reaches the app bar the layout owns. null outside the layout (a test rendering one page).
// setNotFound(true) swaps the route's chrome for CHROME['*'].
export const AppBarContext = createContext<{
  setTitle(title: string | null): void
  setNotFound?(on: boolean): void
  extra: HTMLElement | null
} | null>(null)

// For a screen that answers 404 on its own route (/admin to anyone but an admin): no wide shell, back arrow or title
// gives the route away.
export function useNotFoundChrome() {
  const setNotFound = useContext(AppBarContext)?.setNotFound
  useLayoutEffect(() => {
    if (!setNotFound) return
    setNotFound(true)
    return () => setNotFound(false)
  }, [setNotFound])
}

// Replaces the route's title while the calling screen is mounted, for a title that depends on data ("OO님의 집").
// null or undefined keeps the route's own title.
export function useAppBarTitle(title: string | null | undefined) {
  const setTitle = useContext(AppBarContext)?.setTitle
  useLayoutEffect(() => {
    if (!setTitle || title == null) return
    setTitle(title)
    return () => setTitle(null)
  }, [setTitle, title])
}

// Puts its children in the app bar, between the title and the carol bell (the prototype's `bar`).
export function AppBarExtra({ children }: { children: ReactNode }) {
  const extra = useContext(AppBarContext)?.extra
  return extra ? createPortal(children, extra) : null
}
