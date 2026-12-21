import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { forest, sticker } from '../design/art'
import { Art, Icon, Snow } from '../design/Svg'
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
import { Loading, STOP_ACTION, StopView } from '../features/group/StopView'
import { useNotifySheet } from '../features/notify/notify'
import { NOT_OPEN_MESSAGE, raisedMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { fetchAppConfig, formatKst, isBeforeOpen, phaseAt } from '../lib/time'

type Landing =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'member'; groupId: string }
  | { status: 'ready'; invite: Invite; notOpen: boolean; closed: boolean; openAt: Date }

type Join = { status: 'idle' } | { status: 'joining' } | { status: 'failed'; reason: JoinFailure }

async function loadLanding(code: string, isAdmin: boolean): Promise<Landing> {
  const [config, invite] = await Promise.all([fetchAppConfig(), fetchInvite(code)])
  if (!invite) return { status: 'not_found' }
  if (invite.groupId) return { status: 'member', groupId: invite.groupId }
  const now = new Date()
  return {
    status: 'ready',
    invite,
    notOpen: isBeforeOpen(config.serviceOpenAt, now, isAdmin),
    closed: phaseAt(config, now) !== 'gifting',
    openAt: config.openAt,
  }
}

const LOADING = <Loading>초대장을 불러오는 중이에요</Loading>

const HERO_H = 250
const HERO_FOREST = forest({ seed: 88, W: 390, G: HERO_H - 30, rows: [['far', 10, 75], ['mid', 7, 95], ['near', 3, 115]] })

export function InvitePage() {
  const { code = '' } = useParams()
  const { session, loading, error } = useAuth()
  if (loading) return LOADING
  // A profile that failed to load is not a signed-out user; sending them to /login would leave them stuck there.
  if (error) return <AuthPending />
  // Membership depends on who asks, so a sign-in or sign-out reloads the invite.
  return (
    <InviteLanding
      key={`${session?.user.id ?? 'anon'}:${code}`}
      code={code}
      isAdmin={session?.user.app_metadata.role === 'admin'}
    />
  )
}

function InviteLanding({ code, isAdmin }: { code: string; isAdmin: boolean }) {
  const [landing, setLanding] = useState<Landing>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    loadLanding(code, isAdmin).then(
      (next) => !stale && setLanding(next),
      (e) => {
        console.error('invite load failed', e)
        if (!stale) setLanding({ status: 'error' })
      },
    )
    return () => {
      stale = true
    }
  }, [code, isAdmin, attempt])

  switch (landing.status) {
    case 'loading':
      return LOADING
    case 'error':
      return (
        <StopView icon="info" title="초대장을 불러오지 못했어요">
          <button
            type="button"
            onClick={() => {
              setLanding({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
            {...STOP_ACTION}
          >
            다시 시도
          </button>
        </StopView>
      )
    case 'not_found':
      return (
        <StopView
          icon="info"
          title="초대 링크를 찾을 수 없어요"
          text="링크가 잘렸거나 잘못 복사됐을 수 있어요. 보낸 친구에게 다시 받아 주세요."
        >
          <Link to="/" {...STOP_ACTION}>
            홈으로
          </Link>
        </StopView>
      )
    case 'member':
      return <Navigate to={`/groups/${landing.groupId}`} replace />
    case 'ready':
      return (
        <InviteCard code={code} invite={landing.invite} notOpen={landing.notOpen} closed={landing.closed} openAt={landing.openAt} />
      )
  }
}

function InviteCard({
  code,
  invite,
  notOpen,
  closed,
  openAt,
}: {
  code: string
  invite: Invite
  notOpen: boolean
  closed: boolean
  openAt: Date
}) {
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
  const canJoin = !notOpen && !closed && !full && !settled && join.status !== 'joining'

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

  const warn = (message: string, role: 'alert' | 'status' = 'alert') => (
    <div className="notice warn" role={role}>
      <Icon name={role === 'status' ? 'lock' : 'info'} />
      <span>{message}</span>
    </div>
  )

  return (
    <div className="desk deskstand">
      <section className="treehero" style={{ height: HERO_H }}>
        <Snow density={1.1} />
        <svg
          className="treesvg"
          viewBox={`0 0 390 ${HERO_H}`}
          preserveAspectRatio="xMidYMax slice"
          style={{ position: 'absolute', inset: 0, height: '100%' }}
          aria-hidden="true"
        >
          <Art html={HERO_FOREST} />
        </svg>
        <div
          className="herotext pen"
          style={{ position: 'absolute', left: 0, right: 0, top: 30, zIndex: 3, textAlign: 'center', fontSize: 28, color: 'var(--accent)', textShadow: '0 2px 14px rgb(5 9 18 / .9)' }}
        >
          초대장이 도착했어요
        </div>
      </section>
      <div className="pad" style={{ marginTop: -70, position: 'relative', zIndex: 4 }}>
        <div className="letter invite" style={{ textAlign: 'center', boxShadow: '0 20px 40px -16px rgb(0 0 0 / .7)' }}>
          <Art html={sticker('holly')} className="invite-deco tl" />
          <Art html={sticker('bell')} className="invite-deco tr" />
          <h2 className="to" style={{ margin: '0 0 6px', fontSize: 26, lineHeight: 1.2 }}>
            [{invite.name}]에
            <br />
            초대받았어요
          </h2>
          <p style={{ margin: 0, fontSize: 14, textWrap: 'balance' }}>
            편지와 사진, 노래를 담은 선물 상자를 나눌 거예요.
            <br />
            올해 크리스마스에 함께해 주세요
          </p>
          <div className="invite-rule" aria-hidden="true">
            <Art html={sticker('star')} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 8, margin: '14px 0' }}>
            <div>
              <div className="small" style={{ color: '#6b6256' }}>
                멤버
              </div>
              <b className="tnum" style={{ fontSize: 20 }}>
                {invite.memberCount}명
              </b>
            </div>
            <div>
              <div className="small" style={{ color: '#6b6256' }}>
                개봉
              </div>
              <b className="tnum" style={{ fontSize: 15 }}>
                {formatKst(openAt)}에
                <br />
                선물이 열려요
              </b>
            </div>
          </div>
          {invite.allManito && (
            <div style={{ background: '#efe5d2', borderRadius: 12, padding: '10px 12px', fontSize: 13, textAlign: 'left' }}>
              이 그룹은 마니또 그룹이에요. 마니또 선물을 1개 만들어야 들어갈 수 있어요
            </div>
          )}
        </div>
        <div className="stack" style={{ marginTop: 16 }}>
          {closed ? (
            warn(JOIN_FAILURE_MESSAGE.deadline_passed, 'status')
          ) : (
            <>
              {full && warn(JOIN_FAILURE_MESSAGE.group_full)}
              {join.status === 'failed' && warn(JOIN_FAILURE_MESSAGE[join.reason])}
              <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
                {invite.allManito
                  ? '참여하면 나갈 수 없어요 · 마니또 선물은 고칠 수만 있고 취소할 수 없어요'
                  : '참여하면 나갈 수 없어요'}
              </p>
              {notOpen ? (
                <button type="button" disabled className="btn primary w-full">
                  {NOT_OPEN_MESSAGE}
                </button>
              ) : (
                <button type="button" onClick={start} disabled={!canJoin} className="btn primary w-full">
                  {join.status === 'joining' ? '참여하는 중…' : '참여하기'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
