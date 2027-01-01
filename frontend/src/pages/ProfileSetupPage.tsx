import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { OCCASION, WEB_PURGE_ON } from '../lib/occasion'
import { StopView } from '../app/pages'
import { contactSetupPath, useAuth } from '../auth/auth'
import {
  AVATAR_MAX_EDGE,
  completeProfile,
  NICKNAME_MAX,
  NICKNAME_RESERVED_MESSAGE,
  PHOTO_FAILED_MESSAGE,
  profileSaveFailure,
  removeAvatar,
  uploadAvatar,
  validateNickname,
} from '../features/profile/profile'
import { Icon } from '../design/Svg'
import { AvatarField, NicknameField, PrivacyNotice } from '../features/profile/ProfileFields'
import { SAVE_FAILURE_MESSAGE } from '../features/tree/card'
import { useCountdown } from '../lib/countdown'
import { resizeImage } from '../lib/image'
import { safeReturnTo } from '../lib/returnTo'
import { TOSS } from '../lib/toss'
import { NOT_OPEN_MESSAGE } from '../lib/errors'
import { fetchAppConfig } from '../lib/time'

// path is set once uploaded, so a retry after a failed save does not upload the same photo twice.
type Photo = { blob: Blob; url: string; path: string | null }

// Stand-in target while the open time loads or cannot be read: already passed, so the form shows.
const OPEN_UNKNOWN = new Date(0)

type Submit =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'photo_failed' }
  | { status: 'nickname_reserved' }
  | { status: 'service_not_open' }
  | { status: 'failed' }

export function ProfileSetupPage() {
  const { session, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const returnTo = safeReturnTo(useSearchParams()[0].get('returnTo'))

  const [nickname, setNickname] = useState('')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [age14, setAge14] = useState(false)
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })

  // Keyed on the url: saving the uploaded path makes a new photo object that still shows the same blob.
  const photoUrl = photo?.url
  useEffect(() => (photoUrl ? () => URL.revokeObjectURL(photoUrl) : undefined), [photoUrl])

  const isAdmin = session?.user.app_metadata.role === 'admin'
  // complete_profile and the avatar upload refuse everyone but admins until service_open_at (BE-01).
  // undefined until the open time is known. If it cannot be read the form shows; the server refuses a save before the open.
  const [openAt, setOpenAt] = useState<Date | undefined>()
  useEffect(() => {
    let stale = false
    fetchAppConfig().then(
      (config) => !stale && setOpenAt(config.serviceOpenAt),
      (e: unknown) => {
        console.error('app config load failed', e)
        if (!stale) setOpenAt(OPEN_UNKNOWN)
      },
    )
    return () => {
      stale = true
    }
  }, [])
  // Ticks while closed, so a page left open past the open time shows the form without a reload.
  const opened = useCountdown(openAt ?? OPEN_UNKNOWN).done

  // RequireAuth guarantees a session. A finished profile goes on to the contact, which passes a registered user along.
  if (!session) return null
  if (profile) return <Navigate to={contactSetupPath(returnTo)} replace />
  if (!openAt) return null
  if (!isAdmin && !opened)
    return (
      <StopView title={NOT_OPEN_MESSAGE} text={`${OCCASION.notOpenFrom}프로필을 만들고 카드를 걸 수 있어요`} icon="cal">
        <Link to="/" className="btn primary">
          홈으로
        </Link>
      </StopView>
    )
  const userId = session.user.id
  const kakaoNotify = session.user.app_metadata.provider === 'kakao'

  const problem = validateNickname(nickname)
  const busy = submit.status === 'saving' || photoBusy
  const ready = !problem && privacy && age14 && !busy

  async function pickPhoto(file: File) {
    setPhotoBusy(true)
    try {
      const blob = await resizeImage(file, AVATAR_MAX_EDGE)
      if (photo?.path) void removeAvatar(photo.path)
      setPhoto({ blob, url: URL.createObjectURL(blob), path: null })
      setSubmit({ status: 'idle' })
    } catch (err) {
      console.error('avatar resize failed', err)
      setSubmit({ status: 'photo_failed' })
    } finally {
      setPhotoBusy(false)
    }
  }

  function skipPhoto() {
    if (photo?.path) void removeAvatar(photo.path)
    setPhoto(null)
    setSubmit({ status: 'idle' })
  }

  async function start() {
    if (!ready) return
    setSubmit({ status: 'saving' })
    let avatarPath: string | null = null
    if (photo) {
      try {
        avatarPath = photo.path ?? (await uploadAvatar(userId, photo.blob))
        const path = avatarPath
        setPhoto((p) => p && { ...p, path })
      } catch (err) {
        console.error('avatar upload failed', err)
        setSubmit({ status: 'photo_failed' })
        return
      }
    }
    try {
      await completeProfile(nickname, avatarPath, kakaoNotify)
      await refreshProfile()
      navigate(contactSetupPath(returnTo), { replace: true })
    } catch (err) {
      console.error('complete_profile failed', err)
      const reason = profileSaveFailure(err)
      setSubmit({ status: reason === 'nickname_reserved' || reason === 'service_not_open' ? reason : 'failed' })
    }
  }

  const message =
    submit.status === 'photo_failed'
      ? PHOTO_FAILED_MESSAGE
      : submit.status === 'nickname_reserved'
        ? NICKNAME_RESERVED_MESSAGE
        : submit.status === 'service_not_open'
          ? NOT_OPEN_MESSAGE
          : submit.status === 'failed'
            ? SAVE_FAILURE_MESSAGE.failed
            : null

  return (
    <div className="pad stack">
      <div style={{ textAlign: 'center', marginTop: 4 }}>
        {!TOSS && (
          <span className="chip gold tnum" style={{ marginBottom: 8 }}>
            1 / 2 단계
          </span>
        )}
        <h2 className="hand" style={{ fontSize: 26, margin: 0 }}>
          프로필 설정
        </h2>
        <p className="muted" style={{ margin: '2px 0 0' }}>
          그룹에서 이렇게 보여요
        </p>
      </div>

      <AvatarField
        src={photo?.url ?? null}
        nickname={nickname}
        isDefault={!photo}
        uploadLabel="사진 올리기"
        defaultLabel="기본 이미지로"
        picking={photoBusy}
        disabled={busy}
        onFile={pickPhoto}
        onDefault={skipPhoto}
      />

      <NicknameField
        value={nickname}
        placeholder="겨울산책"
        hint={`최대 ${NICKNAME_MAX}자 · 나중에 마이페이지에서 바꿀 수 있어요`}
        readOnly={submit.status === 'saving'}
        errorId={submit.status === 'nickname_reserved' ? 'profile-error' : undefined}
        onChange={setNickname}
      />

      <div className="panel" style={{ padding: '4px 14px' }}>
        <label className="check" style={{ borderBottom: '1px solid var(--line)' }}>
          <input
            type="checkbox"
            checked={privacy && age14}
            onChange={(e) => {
              setPrivacy(e.target.checked)
              setAge14(e.target.checked)
            }}
          />
          <b style={{ fontWeight: 500 }}>모두 동의</b>
        </label>
        <div className="check">
          <label className="contents">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} />
            <span className="grow">[필수] 개인정보 수집·이용 동의</span>
          </label>
          <button
            type="button"
            className="small"
            aria-expanded={showPrivacy}
            aria-controls="privacy-notice"
            onClick={() => setShowPrivacy((on) => !on)}
            style={{ color: 'var(--ink-2)', background: 'none', border: 0, textDecoration: 'underline', padding: '2px 0' }}
          >
            보기
          </button>
        </div>
        <div id="privacy-notice" hidden={!showPrivacy} className="muted" style={{ padding: '0 0 10px 30px' }}>
          <PrivacyNotice />
        </div>
        <label className="check">
          <input type="checkbox" checked={age14} onChange={(e) => setAge14(e.target.checked)} />
          <span>[필수] 만 {TOSS ? 19 : 14}세 이상이에요</span>
        </label>
      </div>

      {!TOSS && (
        <p className="muted small tnum" style={{ textAlign: 'center', margin: 0 }}>
          모든 데이터는 {WEB_PURGE_ON}에 삭제돼요
        </p>
      )}

      {message && (
        <div className="notice warn" role="alert" id="profile-error">
          <Icon name="info" />
          <span>{message}</span>
        </div>
      )}

      <button type="button" className="btn primary block" onClick={start} disabled={!ready}>
        {submit.status === 'saving' ? '저장 중…' : TOSS ? '시작하기' : '다음'}
      </button>
    </div>
  )
}
