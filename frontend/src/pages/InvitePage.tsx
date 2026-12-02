import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { emptyDraft, entryDraftKey } from '../features/gift/gift'
import { GiftForm } from '../features/gift/GiftForm'
import {
  fetchInvite,
  GROUP_MEMBER_MAX,
  JOIN_FAILURE_MESSAGE,
  joinFailure,
  joinGroup,
  rememberPendingJoin,
  takePendingJoin,
  type Invite,
  type JoinFailure,
} from '../features/group/group'
import { useNotifySheet } from '../features/notify/notify'
import { raisedMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { fetchAppConfig, formatKst, phaseAt } from '../lib/time'

type Landing =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'member'; groupId: string }
  | { status: 'ready'; invite: Invite; closed: boolean; openAt: Date }

type Join = { status: 'idle' } | { status: 'joining' } | { status: 'failed'; reason: JoinFailure }

async function loadLanding(code: string): Promise<Landing> {
  const [config, invite] = await Promise.all([fetchAppConfig(), fetchInvite(code)])
  if (!invite) return { status: 'not_found' }
  if (invite.groupId) return { status: 'member', groupId: invite.groupId }
  return { status: 'ready', invite, closed: phaseAt(config, new Date()) !== 'gifting', openAt: config.openAt }
}

const LOADING = <p className="px-4 py-16 text-center text-muted">초대장을 불러오는 중이에요</p>

export function InvitePage() {
  const { code = '' } = useParams()
  const { session, loading, error } = useAuth()
  if (loading) return LOADING
  // A profile that failed to load is not a signed-out user; sending them to /login would leave them stuck there.
  if (error) return <AuthPending />
  // Membership depends on who asks, so a sign-in or sign-out reloads the invite.
  return <InviteLanding key={`${session?.user.id ?? 'anon'}:${code}`} code={code} />
}

function InviteLanding({ code }: { code: string }) {
  const [landing, setLanding] = useState<Landing>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    loadLanding(code).then(
      (next) => !stale && setLanding(next),
      (e) => {
        console.error('invite load failed', e)
        if (!stale) setLanding({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [code, attempt])

  switch (landing.status) {
    case 'loading':
      return LOADING
    case 'error':
      return (
        <main className="flex flex-col items-center gap-3 px-4 py-16">
          <p>초대장을 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => {
              setLanding({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="rounded-lg border px-4 py-2"
          >
            다시 시도
          </button>
        </main>
      )
    case 'not_found':
      return (
        <main className="flex flex-col items-center gap-4 px-4 py-16">
          <p>초대 링크를 찾을 수 없어요</p>
          <Link to="/" className="rounded-lg border px-4 py-2">
            홈으로
          </Link>
        </main>
      )
    case 'member':
      return <Navigate to={`/groups/${landing.groupId}`} replace />
    case 'ready':
      return <InviteCard code={code} invite={landing.invite} closed={landing.closed} openAt={landing.openAt} />
  }
}

function InviteCard({ code, invite, closed, openAt }: { code: string; invite: Invite; closed: boolean; openAt: Date }) {
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const openNotifySheet = useNotifySheet()
  const [params, setParams] = useSearchParams()
  const [join, setJoin] = useState<Join>({ status: 'idle' })
  // An all-manito group takes the joiner's manito box with the join, made first in the editor's entry mode.
  const [boxStep, setBoxStep] = useState(false)
  const autoJoined = useRef(false)

  // A full group, the deadline or a vanished code will not change on a retry.
  const settled = join.status === 'failed' && join.reason !== 'failed'
  const full = invite.memberCount >= GROUP_MEMBER_MAX
  const canJoin = !closed && !full && !settled && join.status !== 'joining'

  function toLogin() {
    rememberPendingJoin(code)
    // Login sends a user without a profile through profile setup before coming back here.
    navigate(`/login?returnTo=${encodeURIComponent(`/g/${code}?join=1`)}`)
  }

  async function start() {
    if (!profile) return toLogin()
    if (invite.allManito) {
      // A full group never gets here (canJoin); join_group still checks with the box.
      setBoxStep(true)
      return
    }
    setJoin({ status: 'joining' })
    try {
      const groupId = await joinGroup(code)
      navigate(`/groups/${groupId}`, { replace: true })
    } catch (e) {
      console.error('group join failed', e)
      if (raisedMessage(e) === 'not_authenticated') {
        // The session is dead; dropping it keeps /login from sending the user straight back here.
        await supabase.auth.signOut({ scope: 'local' })
        return toLogin()
      }
      setJoin({ status: 'failed', reason: joinFailure(e) })
    }
  }

  // Back from login with ?join=1 the user already chose to join, so it runs without a second tap.
  const joinOnArrival = useEffectEvent(() => {
    if (params.get('join') !== '1') return
    setParams(
      (p) => {
        p.delete('join')
        return p
      },
      { replace: true },
    )
    if (takePendingJoin(code) && profile && canJoin) start()
  })
  // The ref keeps StrictMode's second effect run from joining twice.
  useEffect(() => {
    if (autoJoined.current) return
    autoJoined.current = true
    joinOnArrival()
  }, [])

  if (boxStep)
    return (
      <GiftForm
        mode={{
          kind: 'entry',
          draftKey: entryDraftKey(session?.user.id ?? '', code),
          deadlineMessage: JOIN_FAILURE_MESSAGE.deadline_passed,
          cancel: () => setBoxStep(false),
          // Throws to keep the user on the box screen with the backend's message.
          submit: async (box) => {
            const groupId = await joinGroup(code, box)
            navigate(`/groups/${groupId}`, { replace: true })
            // The box was a first save (FE-10); the sheet skips itself when a channel is saved.
            void openNotifySheet()
          },
        }}
        initial={emptyDraft()}
        initialKind="manito"
        readOnly={false}
      />
    )

  return (
    <main className="flex flex-col gap-6 px-4 pb-8">
      <section className="flex flex-col items-center gap-2 rounded-2xl border-2 border-primary-line bg-primary-soft px-4 py-10 text-center">
        <span className="text-4xl" aria-hidden>
          💌
        </span>
        <h1 className="text-xl font-bold">[{invite.name}]에 초대받았어요</h1>
        <p>멤버 {invite.memberCount}명</p>
        <p className="text-sm text-subtle">{formatKst(openAt)}에 선물이 열려요</p>
      </section>

      {invite.allManito && (
        <p className="rounded-lg bg-notice p-3 text-sm">
          이 그룹은 모두 마니또예요. 마니또 선물을 1개 만들어야 들어갈 수 있어요
        </p>
      )}

      {closed ? (
        <p className="text-center font-semibold">참여가 마감됐어요</p>
      ) : (
        <div className="flex flex-col gap-2">
          {full && <p className="text-center text-sm text-subtle">{JOIN_FAILURE_MESSAGE.group_full}</p>}
          {join.status === 'failed' && (
            <p role="alert" className="text-center text-sm text-danger">
              {JOIN_FAILURE_MESSAGE[join.reason]}
            </p>
          )}
          <p className="text-center text-xs text-faint">
            {invite.allManito
              ? '참여하면 나갈 수 없어요 · 마니또 선물은 고칠 수만 있고 취소할 수 없어요'
              : '참여하면 나갈 수 없어요'}
          </p>
          <button
            type="button"
            onClick={start}
            disabled={!canJoin}
            className="btn-primary"
          >
            {join.status === 'joining' ? '참여하는 중…' : '참여하기'}
          </button>
        </div>
      )}
    </main>
  )
}
