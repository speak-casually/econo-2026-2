import { useEffect, useState, type ChangeEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth'
import {
  AVATAR_MAX_EDGE,
  completeProfile,
  NICKNAME_MAX,
  removeAvatar,
  uploadAvatar,
  validateNickname,
} from '../features/profile/profile'
import { SAVE_FAILURE_MESSAGE } from '../features/tree/card'
import { resizeImage } from '../lib/image'
import { safeReturnTo } from '../lib/returnTo'
import { countChars, firstChar } from '../lib/text'

// path is set once uploaded, so a retry after a failed save does not upload the same photo twice.
type Photo = { blob: Blob; url: string; path: string | null }

type Submit = { status: 'idle' } | { status: 'saving' } | { status: 'photo_failed' } | { status: 'failed' }

const PHOTO_FAILED = '사진을 올리지 못했어요. 다시 시도하거나 건너뛰어 주세요'

export function ProfileSetupPage() {
  const { session, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const returnTo = safeReturnTo(useSearchParams()[0].get('returnTo'))

  const [nickname, setNickname] = useState('')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [age14, setAge14] = useState(false)
  const [submit, setSubmit] = useState<Submit>({ status: 'idle' })

  // Keyed on the url: saving the uploaded path makes a new photo object that still shows the same blob.
  const photoUrl = photo?.url
  useEffect(() => (photoUrl ? () => URL.revokeObjectURL(photoUrl) : undefined), [photoUrl])

  // RequireAuth guarantees a session; a finished profile has nothing to set up.
  if (!session) return null
  if (profile) return <Navigate to={returnTo} replace />
  const userId = session.user.id
  const kakaoNotify = session.user.app_metadata.provider === 'kakao'

  const problem = validateNickname(nickname)
  const busy = submit.status === 'saving' || photoBusy
  const ready = !problem && privacy && age14 && !busy

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // Picking the same file again still fires change.
    if (!file) return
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
      navigate(returnTo, { replace: true })
    } catch (err) {
      console.error('complete_profile failed', err)
      setSubmit({ status: 'failed' })
    }
  }

  const length = countChars(nickname.trim())
  const message =
    submit.status === 'photo_failed' ? PHOTO_FAILED : submit.status === 'failed' ? SAVE_FAILURE_MESSAGE.failed : null

  return (
    <main className="flex flex-col gap-6 px-4 pb-8">
      <div className="flex flex-col gap-1 pt-2">
        <h1 className="text-xl font-semibold">프로필 설정</h1>
        <p className="text-sm text-gray-600">트리와 그룹에서 이렇게 보여요</p>
      </div>

      <section className="flex flex-col items-center gap-3">
        <span className="flex size-24 items-center justify-center overflow-hidden rounded-full bg-red-100 text-3xl font-semibold text-red-700">
          {photo ? <img src={photo.url} alt="고른 프로필 사진" className="size-full object-cover" /> : (firstChar(nickname) ?? '🎁')}
        </span>
        <div className="flex gap-2">
          <label
            className={`rounded-lg border px-4 py-2 text-sm ${busy ? 'opacity-50' : 'cursor-pointer'}`}
          >
            {photoBusy ? '사진 준비 중…' : '사진 올리기'}
            <input type="file" accept="image/*" onChange={pickPhoto} disabled={busy} className="sr-only" />
          </label>
          <button
            type="button"
            onClick={skipPhoto}
            disabled={busy}
            aria-pressed={!photo}
            className={`rounded-lg border px-4 py-2 text-sm disabled:opacity-50 ${photo ? '' : 'border-red-600 bg-red-50'}`}
          >
            건너뛰기(기본 이미지)
          </button>
        </div>
        <p className="text-xs text-gray-500">닉네임과 프로필 사진은 모든 사람에게 보여요</p>
      </section>

      <section className="flex flex-col gap-1">
        <label htmlFor="nickname" className="font-semibold">
          닉네임
        </label>
        {/* No maxLength: it counts UTF-16 units and would cut emoji short; validateNickname counts code points. */}
        <input
          id="nickname"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          readOnly={submit.status === 'saving'}
          autoComplete="nickname"
          className="rounded-lg border px-3 py-2"
        />
        <div className="flex justify-between text-xs">
          <span className="text-gray-500">최대 {NICKNAME_MAX}자 · 나중에 마이페이지에서 바꿀 수 있어요</span>
          <span className={problem === 'too_long' ? 'text-red-600' : 'text-gray-500'}>
            {length}/{NICKNAME_MAX}
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="size-5" />
            [필수] 개인정보 수집·이용 동의
          </label>
          <details className="ml-7 text-sm text-gray-600">
            <summary className="cursor-pointer underline">보기</summary>
            {/* Draft wording until the PM confirms the privacy notice. */}
            <ul className="mt-1 list-disc pl-5">
              <li>수집 항목: 카카오 계정 정보(회원 번호), 닉네임, 프로필 사진, 작성한 카드와 선물</li>
              <li>이용 목적: 서비스 제공, 12/25 선물 개봉 알림</li>
              <li>보유 기간: 2027-01-31에 모두 삭제</li>
            </ul>
          </details>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={age14} onChange={(e) => setAge14(e.target.checked)} className="size-5" />
          [필수] 만 14세 이상이에요
        </label>
      </section>

      {message && (
        <p role="alert" className="text-center text-sm text-red-600">
          {message}
        </p>
      )}

      <button
        type="button"
        onClick={start}
        disabled={!ready}
        className="rounded-lg bg-red-600 py-3 font-semibold text-white disabled:opacity-50"
      >
        {submit.status === 'saving' ? '저장 중…' : '시작하기'}
      </button>

      <p className="text-center text-xs text-gray-500">모든 데이터는 2027-01-31에 삭제돼요</p>
    </main>
  )
}
