import { useState, type ChangeEvent } from 'react'
import { WEB_PURGE_ON } from '../../lib/occasion'
import { Icon } from '../../design/Svg'
import { countChars, firstChar } from '../../lib/text'
import { NICKNAME_MAX, validateNickname } from './profile'
import { TOSS } from '../../lib/toss'
import { PUSH_READY } from '../../lib/tossApp'

const DEFAULT_TONE = '#2E6F5E'

// The large round profile picture: the photo, or the nickname's first letter on the default colour. A photo that
// fails to load falls back to the letter.
export function ProfileAvatar({ src, nickname }: { src: string | null; nickname: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  return (
    <span className="avatar lg" style={{ background: DEFAULT_TONE, color: '#fff', overflow: 'hidden' }}>
      {src && src !== broken ? (
        <img src={src} alt="프로필 사진" onError={() => setBroken(src)} className="size-full object-cover" />
      ) : (
        (firstChar(nickname) ?? '🎁')
      )}
    </span>
  )
}

// The photo inputs of profile setup (FE-03) and the my page's edit sheet (FE-12). The parent resizes the file.
// inline: the picture sits beside its buttons (the sheet) and not above them.
export function AvatarField({
  src,
  nickname,
  isDefault,
  uploadLabel,
  defaultLabel,
  picking,
  disabled,
  inline = false,
  onFile,
  onDefault,
}: {
  src: string | null
  nickname: string
  isDefault: boolean
  uploadLabel: string
  defaultLabel: string
  picking: boolean
  disabled: boolean
  inline?: boolean
  onFile(file: File): void
  onDefault(): void
}) {
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // Picking the same file again still fires change.
    if (file) onFile(file)
  }

  const buttons = (
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: inline ? undefined : 'center' }}>
      <label className="btn sm" style={disabled ? { opacity: 0.4 } : { cursor: 'pointer' }}>
        <Icon name="photo" />
        {picking ? '사진 준비 중…' : uploadLabel}
        <input type="file" accept="image/*" onChange={pick} disabled={disabled} className="sr" />
      </label>
      {/* No photo already means the default image, so the button only appears to take a photo back off. */}
      {!isDefault && (
        <button type="button" className="btn sm" onClick={onDefault} disabled={disabled}>
          {defaultLabel}
        </button>
      )}
    </div>
  )
  const note = (
    <p className="muted small" style={{ margin: 0 }}>
      닉네임과 프로필 사진은 모든 사람에게 보여요
    </p>
  )
  const picture = <ProfileAvatar src={src} nickname={nickname} />

  if (inline)
    return (
      <section className="row" style={{ gap: 12 }}>
        {picture}
        <div className="grow stack" style={{ gap: 8 }}>
          {buttons}
          {note}
        </div>
      </section>
    )
  return (
    <section style={{ display: 'grid', justifyItems: 'center', gap: 10 }}>
      {picture}
      {buttons}
      {note}
    </section>
  )
}

// errorId: the id of the message that says what is wrong with this nickname, while one is shown.
export function NicknameField({
  value,
  hint,
  placeholder,
  readOnly,
  errorId,
  onChange,
}: {
  value: string
  hint: string
  placeholder?: string
  readOnly: boolean
  errorId?: string
  onChange(value: string): void
}) {
  const tooLong = validateNickname(value) === 'too_long'
  return (
    <section className="stack" style={{ gap: 6 }}>
      <label className="field">
        <span>
          닉네임
          <span className={`count tnum${tooLong ? ' over' : ''}`}>
            {countChars(value.trim())}/{NICKNAME_MAX}
          </span>
        </span>
        {/* No maxLength: it counts UTF-16 units and would cut emoji short; validateNickname counts code points. */}
        <input
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          readOnly={readOnly}
          placeholder={placeholder}
          autoComplete="nickname"
          aria-invalid={tooLong || !!errorId || undefined}
          aria-describedby={errorId ? `${errorId} nickname-hint` : 'nickname-hint'}
        />
      </label>
      <p className="muted small" id="nickname-hint" style={{ margin: 0 }}>
        {hint}
      </p>
    </section>
  )
}

// Draft wording until the PM confirms the privacy notice.
export function PrivacyNotice() {
  return (
    <ul className="small" style={{ margin: 0, paddingLeft: 20 }}>
      {TOSS ? (
        <>
          <li>수집 항목: 토스가 주는 사용자 식별키(이름·전화번호는 받지 않아요), 닉네임, 프로필 사진, 작성한 카드와 선물</li>
          <li>이용 목적: 서비스 제공{PUSH_READY && ', 선물 개봉 알림(켠 사람만)'}</li>
        </>
      ) : (
        <>
          <li>수집 항목: 카카오 계정 정보(회원 번호), 닉네임, 프로필 사진, 작성한 카드와 선물</li>
          <li>12/25 알림 연락처: 휴대폰 번호와 이메일 중 하나 이상(직접 입력, 인증한 것만 저장)</li>
          <li>이용 목적: 서비스 제공, 연락처 인증번호 발송, 12/25 선물 개봉 알림</li>
          <li>처리 위탁: 솔라피(문자 발송), Resend(메일 발송, 미국으로 국외 이전: 이메일 주소와 메일 내용, 발송할 때 전송)</li>
        </>
      )}
      <li>보유 기간: {TOSS ? '서비스를 이용하는 동안. 삭제를 원하면 마이의 문의하기로 요청해 주세요' : `${WEB_PURGE_ON}에 모두 삭제`}</li>
    </ul>
  )
}
