import { useEffect, useState } from 'react'
import { useAuth, type Profile } from '../../auth/auth'
import { resizeImage } from '../../lib/image'
import { formatKst } from '../../lib/time'
import { avatarUrl } from '../tree/api'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import {
  AVATAR_MAX_EDGE,
  NICKNAME_MAX,
  NICKNAME_RESERVED_MESSAGE,
  profileSaveFailure,
  updateProfile,
  uploadAvatar,
  validateNickname,
} from './profile'
import { AvatarField, NicknameField } from './ProfileFields'

// keep: the saved photo stays. new: path is set once uploaded, so a retry does not upload the same photo twice.
type PhotoEdit = { kind: 'keep' } | { kind: 'default' } | { kind: 'new'; blob: Blob; url: string; path: string | null }

type Submit = 'idle' | 'saving' | 'photo_failed' | 'deadline_passed' | 'nickname_reserved' | 'failed'

const SUBMIT_MESSAGE: Partial<Record<Submit, string>> = {
  photo_failed: '사진을 올리지 못했어요. 다시 시도하거나 기본 이미지로 바꿔 주세요',
  deadline_passed: '마감됐어요',
  nickname_reserved: NICKNAME_RESERVED_MESSAGE,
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
  const [nickname, setNickname] = useState(profile.nickname)
  const [photo, setPhoto] = useState<PhotoEdit>({ kind: profile.avatarPath ? 'keep' : 'default' })
  const [picking, setPicking] = useState(false)
  const [submit, setSubmit] = useState<Submit>('idle')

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
    // ponytail: a replaced photo stays in storage until the 2027-01-31 wipe; delete it here if storage gets tight.
    let avatarPath = photo.kind === 'keep' ? profile.avatarPath : null
    if (photo.kind === 'new') {
      try {
        avatarPath = photo.path ?? (await uploadAvatar(profile.id, photo.blob))
        const path = avatarPath
        setPhoto((p) => (p.kind === 'new' ? { ...p, path } : p))
      } catch (err) {
        console.error('avatar upload failed', err)
        return setSubmit('photo_failed')
      }
    }
    try {
      await updateProfile(profile.id, nickname, avatarPath)
      await refreshProfile()
      onClose()
    } catch (err) {
      console.error('profile update failed', err)
      setSubmit(profileSaveFailure(err))
    }
  }

  const message = SUBMIT_MESSAGE[submit]

  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-labelledby="profile-edit-title"
      onCancel={(e) => submit === 'saving' && e.preventDefault()}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => submit !== 'saving' && e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-app rounded-t-2xl p-0 backdrop:bg-backdrop"
    >
      <div className="flex flex-col gap-5 px-4 pt-6 pb-8">
        <p id="profile-edit-title" className="text-center text-lg font-semibold">
          프로필 수정
        </p>

        <AvatarField
          src={src}
          nickname={nickname}
          isDefault={photo.kind === 'default'}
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
          onChange={setNickname}
        />

        {message && (
          <p role="alert" className="text-center text-sm text-danger">
            {message}
          </p>
        )}

        <button type="button" onClick={save} disabled={!ready} className="btn-primary">
          {submit === 'saving' ? '저장 중…' : '저장'}
        </button>

        <form method="dialog">
          <button type="submit" disabled={submit === 'saving'} className="w-full py-2 text-sm text-muted underline">
            닫기
          </button>
        </form>
      </div>
    </dialog>
  )
}
