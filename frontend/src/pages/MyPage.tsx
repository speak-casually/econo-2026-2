import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { signOut, useAuth, type Profile } from '../auth/auth'
import { fetchMyGroups, type MyGroup } from '../features/group/home'
import { CalendarButton } from '../features/notify/CalendarButton'
import {
  fetchNotifySettings,
  notifyRow,
  useNotifySheet,
  useNotifySheetCloses,
  type NotifySettings,
} from '../features/notify/notify'
import { ProfileEditSheet } from '../features/profile/ProfileEditSheet'
import { fetchCardBy, type TreeCard } from '../features/tree/api'
import { Avatar } from '../features/tree/Avatar'
import { CardPreview } from '../features/tree/CardPreview'
import { fetchAppConfig, formatKst, phaseAt, type Phase } from '../lib/time'

// notify is null while BE-01 has nowhere to save a channel.
export type MyPageData = {
  card: TreeCard | null
  groups: MyGroup[]
  notify: NotifySettings | null
  phase: Phase
  deadlineAt: Date
  openAt: Date
}

type MyPageLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: MyPageData }

async function loadMyPage(userId: string): Promise<MyPageData> {
  const [config, card, groups, notify] = await Promise.all([
    fetchAppConfig(),
    fetchCardBy(userId),
    fetchMyGroups(userId),
    fetchNotifySettings(userId),
  ])
  return { card, groups, notify, phase: phaseAt(config, new Date()), deadlineAt: config.deadlineAt, openAt: config.openAt }
}

export function MyPage() {
  const { profile } = useAuth()
  const [load, setLoad] = useState<MyPageLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // A closed notify sheet may have saved a new channel, so the page loads again to show it.
  const sheetCloses = useNotifySheetCloses()
  const userId = profile?.id

  useEffect(() => {
    if (!userId) return
    let stale = false
    loadMyPage(userId).then(
      (data) => !stale && setLoad({ status: 'ready', data }),
      (e) => {
        console.error('my page load failed', e)
        if (!stale) setLoad({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [userId, attempt, sheetCloses])

  // RequireProfile guarantees a profile.
  if (!profile) return null

  switch (load.status) {
    case 'loading':
      return <p className="px-4 py-16 text-center text-muted">불러오는 중이에요</p>
    case 'error':
      return (
        <main className="flex flex-col items-center gap-3 px-4 py-16">
          <p>마이페이지를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => {
              setLoad({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="rounded-lg border px-4 py-2"
          >
            다시 시도
          </button>
        </main>
      )
    case 'ready':
      return <MyPageView profile={profile} data={load.data} />
  }
}

function MyPageView({ profile, data }: { profile: Profile; data: MyPageData }) {
  const navigate = useNavigate()
  const openNotifySheet = useNotifySheet()
  const [editing, setEditing] = useState(false)
  const { card, groups } = data
  const notify = notifyRow(data.notify, data.phase)
  const calendar = data.phase !== 'opened'

  async function logout() {
    // Leave the profile-only route first, so its guard does not send the signed-out user to the login screen.
    // flushSync renders home before the session goes; a transition would still show /me when it does.
    await navigate('/', { replace: true, flushSync: true })
    await signOut()
  }

  return (
    <main className="flex flex-col gap-8 px-4 pb-8">
      <h1 className="sr-only">마이페이지</h1>

      <section className="flex items-center gap-4 pt-2">
        <span className="size-16 shrink-0 overflow-hidden rounded-full bg-avatar text-2xl">
          <Avatar author={profile} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-lg font-semibold">{profile.nickname}</p>
          <p className="text-sm text-subtle">카카오 로그인</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="shrink-0 rounded-lg border px-4 py-2 text-sm">
          수정
        </button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">내 카드</h2>
        {card ? (
          <Link to={`/cards/${card.id}`} className="flex items-center gap-4 rounded-lg border p-3">
            <div className="w-28 shrink-0">
              <CardPreview template={card.template} letter={card.letter} flipped={false} />
            </div>
            <div className="flex flex-col gap-1">
              <span>공개 트리에 건 카드</span>
              <span className="text-like">♥ {card.likeCount}</span>
            </div>
          </Link>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-lg border px-3 py-6">
            <p className="text-subtle">아직 카드를 걸지 않았어요</p>
            <Link to="/cards/new" className="btn-primary px-6">
              카드 걸기
            </Link>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">내 그룹</h2>
        {groups.length === 0 ? (
          <p className="text-sm text-subtle">아직 참여한 그룹이 없어요</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {groups.map((g) => (
              <li key={g.id}>
                <Link to={`/groups/${g.id}`} className="flex flex-col gap-0.5 rounded-lg border px-3 py-2">
                  <span className="truncate font-semibold">{g.name}</span>
                  <span className="text-sm text-subtle">멤버 {g.memberCount}명 · {formatKst(data.openAt)} 개봉</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link to="/groups/new" className="rounded-lg border py-2 text-center">
          + 그룹 만들기
        </Link>
      </section>

      {(notify || calendar) && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">알림</h2>
          {notify && (
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm text-subtle">알림 받을 곳</span>
                <span className="truncate font-semibold">{notify.value}</span>
                <span className="text-xs text-muted">{formatKst(data.openAt)} 선물이 열렸다고 알려드려요</span>
              </div>
              {notify.canChange && (
                <button
                  type="button"
                  onClick={() => openNotifySheet({ change: true })}
                  className="shrink-0 rounded-lg border px-4 py-2 text-sm"
                >
                  변경
                </button>
              )}
            </div>
          )}
          {calendar && <CalendarButton openAt={data.openAt} />}
        </section>
      )}

      <footer className="flex flex-col items-center gap-3 text-center">
        <button type="button" onClick={logout} className="text-sm text-subtle underline">
          로그아웃
        </button>
        <p className="text-xs text-muted">탈퇴 기능 없음 · 2027-01-31에 모든 데이터가 삭제돼요</p>
        <Link to="/credits" className="text-xs text-muted underline">
          캐롤 출처
        </Link>
      </footer>

      {editing && <ProfileEditSheet
          profile={profile}
          nicknameLockedAt={data.phase === 'gifting' ? null : data.deadlineAt}
          onClose={() => setEditing(false)}
        />}
    </main>
  )
}
