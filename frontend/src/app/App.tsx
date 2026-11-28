import { createBrowserRouter } from 'react-router'
import { Layout } from './Layout'
import { NotFound, Placeholder } from './pages'

// Every route from frontend/spec/README.md; each FE task swaps its placeholder for the real screen.
const screens: [path: string, name: string][] = [
  ['/', '홈'],
  ['/login', '로그인'],
  ['/auth/callback', '로그인 콜백'],
  ['/profile/setup', '프로필 설정'],
  ['/cards', '카드 목록'],
  ['/cards/new', '카드 꾸미기'],
  ['/cards/:id', '카드 보기'],
  ['/cards/:id/edit', '카드 꾸미기'],
  ['/groups/new', '그룹 만들기'],
  ['/g/:code', '초대 랜딩'],
  ['/groups/:groupId', '그룹 홈'],
  ['/groups/:groupId/members/:userId', '집 내부'],
  ['/groups/:groupId/gifts/new', '선물상자 꾸미기'],
  ['/groups/:groupId/gifts/:boxId/edit', '선물상자 꾸미기'],
  ['/groups/:groupId/open', '개봉'],
  ['/me', '마이페이지'],
  ['/admin', '관리 화면'],
]

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      ...screens.map(([path, name]) => ({ path, element: <Placeholder name={name} /> })),
      { path: '*', element: <NotFound /> },
    ],
  },
])
