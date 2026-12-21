import { useEffect, useState } from 'react'
import { useAuth, type Profile } from '../../auth/auth'
import { Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { resizeImage } from '../../lib/image'
import { formatKst } from '../../lib/time'
import { avatarUrl } from '../tree/api'
import { NOT_OPEN_MESSAGE } from '../../lib/errors'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import {
  AVATAR_MAX_EDGE,
  NICKNAME_MAX,
  NICKNAME_RESERVED_MESSAGE,
  followNewerProfile,
  photoChoiceOf,
  profileSaveFailure,
  removeAvatar,
  updateProfile,
  uploadAvatar,
  validateNickname,
} from './profile'
import { AvatarField, NicknameField } from './ProfileFields'

// keep: the saved photo stays. new: path is set once uploaded, so a retry does not upload the same photo twice.
type PhotoEdit = { kind: 'keep' } | { kind: 'default' } | { kind: 'new'; blob: Blob; url: string; path: string | null }

type Submit = 'idle' | 'saving' | 'photo_failed' | 'deadline_passed' | 'nickname_reserved' | 'service_not_open' | 'failed'

const SUBMIT_MESSAGE: Partial<Record<Submit, string>> = {
  photo_failed: '사진을 올리지 못했어요. 다시 시도하거나 기본 이미지로 바꿔 주세요',
  deadline_passed: '마감됐어요',
  nickname_reserved: NICKNAME_RESERVED_MESSAGE,
  service_not_open: NOT_OPEN_MESSAGE,
  failed: SAVE_FAILURE_MESSAGE.failed,
}

// Opens as a modal as soon as it mounts; 닫기, Esc, the backdrop and a successful save all call onClose.
// While saving nothing closes it, so the save's own onClose cannot close a sheet opened again.
// nicknameLockedAt: set once the deadline has passed, when only the photo can change.
export function ProfileEditSheet({
  profile,
  nicknameLockedAt,
  onClose,
}: {
  profile: Profile
  nicknameLockedAt: Date | null
  onClose(): void
}) {
  const { refreshProfile } = useAuth()
  // What the fields started from; a save sends only what differs from it.
  const [opened, setOpened] = useState(profile)
  const [nickname, setNickname] = useState(profile.nickname)
  const [photo, setPhoto] = useState<PhotoEdit>({ kind: photoChoiceOf(profile) })
  const [picking, setPicking] = useState(false)
  const [submit, setSubmit] = useState<Submit>('idle')

  // A newer profile arriving while the sheet is open: see followNewerProfile.
  if (submit !== 'saving' && (profile.nickname !== opened.nickname || profile.avatarPath !== opened.avatarPath)) {
    const next = followNewerProfile(opened, profile, nickname, photo.kind)
    setOpened(profile)
    setNickname(next.nickname)
    if (next.photo && next.photo !== photo.kind) setPhoto({ kind: next.photo })
  }

  const newUrl = photo.kind === 'new' ? photo.url : null
  useEffect(() => (newUrl ? () => URL.revokeObjectURL(newUrl) : undefined), [newUrl])

  const busy = submit === 'saving' || picking
  const ready = !validateNickname(nickname) && !busy
  const src =
    photo.kind === 'new' ? photo.url : photo.kind === 'keep' && profile.avatarPath ? avatarUrl(profile.avatarPath) : null

  async function pickPhoto(file: File) {
    setPicking(true)
    try {
      const blob = await resizeImage(file, AVATAR_MAX_EDGE)
      setPhoto({ kind: 'new', blob, url: URL.createObjectURL(blob), path: null })
      setSubmit('idle')
    } catch (err) {
      console.error('avatar resize failed', err)
      setSubmit('photo_failed')
    } finally {
      setPicking(false)
    }
  }

  async function save() {
    if (!ready) return
    setSubmit('saving')
    const changes: Parameters<typeof updateProfile>[1] = {}
    if (nickname.trim() !== opened.nickname) changes.nickname = nickname.trim()
    if (photo.kind === 'default' && opened.avatarPath) changes.avatar_path = null
    if (photo.kind === 'new') {
      try {
        const path = photo.path ?? (await uploadAvatar(profile.id, photo.blob))
        changes.avatar_path = path
        setPhoto((p) => (p.kind === 'new' ? { ...p, path } : p))
      } catch (err) {
        console.error('avatar upload failed', err)
        return setSubmit('photo_failed')
      }
    }
    try {
      await updateProfile(profile.id, changes)
      // The avatars bucket is public, so a replaced or removed photo would stay readable at its old URL.
      if (changes.avatar_path !== undefined && opened.avatarPath) void removeAvatar(opened.avatarPath)
      await refreshProfile()
      onClose()
    } catch (err) {
      console.error('profile update failed', err)
      setSubmit(profileSaveFailure(err))
    }
  }

  const message = SUBMIT_MESSAGE[submit]

  return (
    <Sheet aria-labelledby="profile-edit-title" locked={submit === 'saving'} onClose={onClose}>
      <h2 className="hand" id="profile-edit-title">
        프로필 수정
      </h2>
      <div className="stack">
        <AvatarField
          inline
          src={src}
          nickname={nickname}
          isDefault={photo.kind === 'default'}
          uploadLabel="사진 바꾸기"
          defaultLabel="기본 이미지"
          picking={picking}
          disabled={busy}
          onFile={pickPhoto}
          onDefault={() => {
            setPhoto({ kind: 'default' })
            setSubmit('idle')
          }}
        />

        <NicknameField
          value={nickname}
          hint={nicknameLockedAt ? `${formatKst(nicknameLockedAt)}까지만 바꿀 수 있어요` : `최대 ${NICKNAME_MAX}자`}
          readOnly={submit === 'saving' || !!nicknameLockedAt}
          errorId={submit === 'nickname_reserved' ? 'profile-edit-error' : undefined}
          onChange={setNickname}
        />

        {message && (
          <div className="notice warn" role="alert" id="profile-edit-error">
            <Icon name="info" />
            <span>{message}</span>
          </div>
        )}

        <div className="row">
          <form method="dialog" className="contents">
            <button type="submit" className="btn block" disabled={submit === 'saving'}>
              닫기
            </button>
          </form>
          <button type="button" className="btn primary block" onClick={save} disabled={!ready}>
            {submit === 'saving' ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
