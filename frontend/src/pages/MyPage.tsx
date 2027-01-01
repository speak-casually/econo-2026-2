import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { OCCASION, WEB_PURGE_ON } from '../lib/occasion'
import { StopView } from '../app/pages'
import { signOut, useAuth, type Profile } from '../auth/auth'
import { Icon } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal } from '../design/ui'
import { fetchSentGifts, type SentGift } from '../features/gift/api'
import { SentGifts } from '../features/gift/SentGifts'
import { fetchInquiryUnread } from '../features/inquiry/inquiry'
import { SIGNING_OUT_STATE } from '../features/landing/steps'
import {
  clearContact,
  CONTACT_FAILURE_MESSAGE,
  contactRow,
  fetchNotifySettings,
  useNotifySheet,
  useNotifySheetCloses,
  type ContactChannel,
  type NotifySettings,
} from '../features/notify/notify'
import { fetchPush, turnOffPush, useTurnOnPush } from '../features/notify/tossPush'
import { ProfileEditSheet } from '../features/profile/ProfileEditSheet'
import { ProfileAvatar } from '../features/profile/ProfileFields'
import { avatarUrl, fetchMyCards, type MyCard } from '../features/tree/api'
import { CardArt } from '../features/tree/CardPreview'
import { useScreenData, warmScreen } from '../lib/screenData'
import { TOSS } from '../lib/toss'
import { fetchAppConfig, formatKst, phaseAt, type Phase } from '../lib/time'

// notify is null when I have no settings row.
export type MyPageData = {
  cards: MyCard[]
  // Only those that have opened, since no reply can exist before that; null when they could not be loaded.
  sentGifts: SentGift[] | null
  notify: NotifySettings | null
  // The Toss gift-open push: on, off, or null to hide it.
  push: boolean | null
  // An operator reply I have not read: a dot on 문의하기.
  inquiryUnread: boolean
  // The website's one open time, for its 12/25 notice.
  phase: Phase
  openAt: Date
}

async function loadMyPage(userId: string, shown: MyPageData | null): Promise<MyPageData> {
  const [config, sentGifts, cards, notify, push, inquiryUnread] = await Promise.all([
    fetchAppConfig(),
    fetchSentGifts(userId).catch((e: unknown) => {
      console.error('sent gifts load failed', e)
      return shown?.sentGifts ?? null
    }),
    fetchMyCards(userId),
    fetchNotifySettings(userId),
    fetchPush(userId).catch((e: unknown) => {
      console.error('push load failed', e)
      return shown?.push ?? null
    }),
    // Only a dot: without it the page still shows.
    fetchInquiryUnread().catch((e: unknown) => {
      console.error('inquiry unread load failed', e)
      return false
    }),
  ])
  return { cards, notify, push, inquiryUnread, sentGifts, phase: phaseAt(config.openAt, new Date()), openAt: config.openAt }
}

const myPageKey = (userId: string) => `me:${userId}`

export const warmMyPage = (userId: string) => warmScreen(myPageKey(userId), () => loadMyPage(userId, null))

export function MyPage() {
  const { session, profile } = useAuth()
  // RequireProfile guarantees a profile.
  if (!profile) return null
  return <MyPageLoader profile={profile} isAdmin={session?.user.app_metadata.role === 'admin'} />
}

function MyPageLoader({ profile, isAdmin }: { profile: Profile; isAdmin: boolean }) {
  // A closed notify sheet may have saved a new contact, so the page loads again to show it.
  const { state, retry } = useScreenData<MyPageData>(myPageKey(profile.id), (shown) => loadMyPage(profile.id, shown), useNotifySheetCloses())

  switch (state.status) {
    case 'loading':
      return (
        <p className="pad muted" role="status" style={{ textAlign: 'center', paddingBlock: 64 }}>
          불러오는 중이에요
        </p>
      )
    case 'error':
      return (
        <StopView title="마이페이지를 불러오지 못했어요" icon="info">
          <button type="button" className="btn primary" onClick={retry}>
            다시 시도
          </button>
        </StopView>
      )
    case 'ready':
      return state.data && <MyPageView profile={profile} isAdmin={isAdmin} data={state.data} reload={retry} />
  }
}

function MyPageView({ profile, isAdmin, data, reload }: { profile: Profile; isAdmin: boolean; data: MyPageData; reload(): void }) {
  const navigate = useNavigate()
  const openNotifySheet = useNotifySheet()
  const [editing, setEditing] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const { cards } = data
  const contact = contactRow(data.notify, data.phase)
  const [clearing, setClearing] = useState<ContactChannel | null>(null)
  const openAt = formatKst(data.openAt)

  async function logout() {
    // Leave the profile-only route first, so its guard does not send the signed-out user to the login screen.
    // flushSync renders landing before the session goes; signingOut keeps '/' from bouncing back to /groups.
    await navigate('/', { replace: true, flushSync: true, state: SIGNING_OUT_STATE })
    await signOut()
  }

  return (
    <div className="pad stack deskwide mypage">
      <div className="deskcol">
        <div className="row" style={{ gap: 14 }}>
          <ProfileAvatar src={profile.avatarPath ? avatarUrl(profile.avatarPath) : null} nickname={profile.nickname} />
          <div className="grow">
            <div className="hand" style={{ fontSize: 28, lineHeight: 1.1, overflowWrap: 'anywhere' }}>
              {profile.nickname}
            </div>
            <div className="muted small">{TOSS ? '토스로 시작했어요' : '카카오 로그인'}</div>
          </div>
          <button type="button" className="btn sm" onClick={() => setEditing(true)}>
            <Icon name="edit" />
            수정
          </button>
        </div>

        <section className="panel">
          <h3>내 카드</h3>
          {cards.length === 0 && (
            <div className="row">
              <span className="grow muted">아직 카드를 걸지 않았어요</span>
              <Link className="btn sm primary" to="/groups">
                친구 집 가기
              </Link>
            </div>
          )}
          {cards.map((card) => (
            <Link key={card.id} className="listrow" to={`/cards/${card.id}`}>
              <div style={{ width: 48, borderRadius: 8, overflow: 'hidden', aspectRatio: '3/4', flex: 'none' }}>
                <CardArt template={card.template} drawingPath={card.drawingPath} stickers={card.stickers} lazy />
              </div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="truncate">
                  {card.houseNickname}님의 집 · {card.groupName}
                </div>
                <div className="muted small tnum">♥ {card.likeCount}</div>
              </div>
              <Icon name="right" />
            </Link>
          ))}
        </section>

      </div>
      <div className="deskcol">
        <SentGifts gifts={data.sentGifts} />

        {TOSS && data.push !== null && <PushPanel userId={profile.id} on={data.push} reload={reload} />}

        {contact && !TOSS && (
          <section className="panel">
            <h3>12/25 알림</h3>
            <p className="muted small" style={{ margin: '0 0 6px' }}>
              {contact.canChange
                ? `${openAt}에 ${[contact.phone && '문자', contact.email && '메일'].filter(Boolean).join('·')}로 알려드려요`
                : OCCASION.letterHead}
            </p>
            {(['sms', 'email'] as const).map((ch) => {
              const value = ch === 'sms' ? contact.phone : contact.email
              const other = ch === 'sms' ? contact.email : contact.phone
              return (
                <div key={ch} className="row" style={{ alignItems: 'center', padding: '6px 0' }}>
                  <Icon name="bell" />
                  <div className="grow" style={{ overflowWrap: 'anywhere' }}>
                    {ch === 'sms' ? '문자' : '이메일'} · <span className={value ? 'tnum' : 'muted'}>{value ?? '없음'}</span>
                  </div>
                  {contact.canChange && (
                    <>
                      <button type="button" className="btn sm" onClick={() => openNotifySheet({ change: true, channel: ch })}>
                        {value ? '변경' : '추가'}
                      </button>
                      {/* The last contact can only be replaced: someone registered stays registered. */}
                      {value && other && (
                        <button type="button" className="btn sm" onClick={() => setClearing(ch)}>
                          삭제
                        </button>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </section>
        )}

        <section className="panel" style={{ padding: '4px 14px' }}>
          <Link className="listrow" to="/inquiry">
            <Icon name="help" />
            <span className="grow">문의하기</span>
            {data.inquiryUnread && <i className="vdot" role="img" aria-label="새 답장" />}
            <Icon name="right" />
          </Link>
          <Link className="listrow" to="/credits">
            <Icon name={TOSS ? 'info' : 'music'} />
            <span className="grow">{TOSS ? '개인정보 안내' : '캐롤 출처'}</span>
            <Icon name="right" />
          </Link>
          {isAdmin && !TOSS && (
            <Link className="listrow" to="/admin">
              <Icon name="list" />
              <span className="grow">관리 화면</span>
              <span className="chip">운영자</span>
            </Link>
          )}
          <button type="button" className="listrow" onClick={() => setLeaving(true)} style={{ color: 'var(--holly)' }}>
            <span className="grow">로그아웃</span>
          </button>
        </section>

        {!TOSS && (
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            <span className="tnum">{WEB_PURGE_ON}</span>에 모든 데이터가 삭제돼요
          </p>
        )}
      </div>
      {editing && (
        <ProfileEditSheet profile={profile} onClose={() => setEditing(false)} />
      )}
      {clearing && (
        <Modal aria-labelledby="clear-contact-title" onClose={() => setClearing(null)}>
          <h2 className="hand" id="clear-contact-title">
            {clearing === 'sms' ? '전화번호를' : '이메일을'} 지울까요?
          </h2>
          <p className="muted">12/25 알림이 이 연락처로는 가지 않아요</p>
          <div className="row" style={{ marginTop: 14 }}>
            <form method="dialog" className="contents">
              <button type="submit" className="btn block">
                취소
              </button>
            </form>
            <button
              type="button"
              className="btn primary block"
              onClick={async () => {
                const failure = await clearContact(clearing)
                setClearing(null)
                if (failure) toast(CONTACT_FAILURE_MESSAGE[failure])
                else reload()
              }}
            >
              지우기
            </button>
          </div>
        </Modal>
      )}
      {leaving && (
        <Modal aria-labelledby="logout-title" onClose={() => setLeaving(false)}>
          <h2 className="hand" id="logout-title">
            로그아웃할까요?
          </h2>
          <p className="muted">걸어 둔 카드와 선물은 그대로 남아요</p>
          <div className="row" style={{ marginTop: 14 }}>
            <form method="dialog" className="contents">
              <button type="submit" className="btn block">
                취소
              </button>
            </form>
            <button type="button" className="btn primary block" onClick={logout}>
              로그아웃
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function PushPanel({ userId, on, reload }: { userId: string; on: boolean; reload(): void }) {
  const { turnOn, pending } = useTurnOnPush(reload)
  const [stopping, setStopping] = useState(false)
  async function turnOff() {
    setStopping(true)
    try {
      await turnOffPush(userId)
      reload()
    } catch (e) {
      console.error('push turn-off failed', e)
      toast('알림을 끄지 못했어요. 다시 눌러 주세요')
    } finally {
      setStopping(false)
    }
  }
  return (
    <section className="panel">
      <div className="row" style={{ alignItems: 'center' }}>
        <Icon name="bell" />
        <div className="grow">
          선물 개봉 알림 · <span className={on ? undefined : 'muted'}>{on ? '켜짐' : '꺼짐'}</span>
        </div>
        <button type="button" className="btn sm" onClick={on ? turnOff : turnOn} disabled={pending || stopping}>
          {on ? '끄기' : '알림 받기'}
        </button>
      </div>
    </section>
  )
}
