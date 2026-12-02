import type { ChangeEvent } from 'react'
import { countChars, firstChar } from '../../lib/text'
import { NICKNAME_MAX, validateNickname } from './profile'

// The photo inputs of profile setup (FE-03) and the my page's edit sheet (FE-12). The parent resizes the file.
export function AvatarField({
  src,
  nickname,
  isDefault,
  defaultLabel,
  picking,
  disabled,
  onFile,
  onDefault,
}: {
  src: string | null
  nickname: string
  isDefault: boolean
  defaultLabel: string
  picking: boolean
  disabled: boolean
  onFile(file: File): void
  onDefault(): void
}) {
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // Picking the same file again still fires change.
    if (file) onFile(file)
  }

  return (
    <section className="flex flex-col items-center gap-3">
      <span className="flex size-24 items-center justify-center overflow-hidden rounded-full bg-avatar text-3xl font-semibold text-avatar-foreground">
        {src ? <img src={src} alt="고른 프로필 사진" className="size-full object-cover" /> : (firstChar(nickname) ?? '🎁')}
      </span>
      <div className="flex gap-2">
        <label className={`rounded-lg border px-4 py-2 text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
          {picking ? '사진 준비 중…' : '사진 올리기'}
          <input type="file" accept="image/*" onChange={pick} disabled={disabled} className="sr-only" />
        </label>
        <button
          type="button"
          onClick={onDefault}
          disabled={disabled}
          aria-pressed={isDefault}
          className={`rounded-lg border px-4 py-2 text-sm disabled:opacity-50 ${isDefault ? 'border-primary bg-primary-soft' : ''}`}
        >
          {defaultLabel}
        </button>
      </div>
      <p className="text-xs text-muted">닉네임과 프로필 사진은 모든 사람에게 보여요</p>
    </section>
  )
}

export function NicknameField({
  value,
  hint,
  readOnly,
  onChange,
}: {
  value: string
  hint: string
  readOnly: boolean
  onChange(value: string): void
}) {
  return (
    <section className="flex flex-col gap-1">
      <label htmlFor="nickname" className="font-semibold">
        닉네임
      </label>
      {/* No maxLength: it counts UTF-16 units and would cut emoji short; validateNickname counts code points. */}
      <input
        id="nickname"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        autoComplete="nickname"
        className="rounded-lg border px-3 py-2"
      />
      <div className="flex justify-between text-xs">
        <span className="text-muted">{hint}</span>
        <span className={validateNickname(value) === 'too_long' ? 'text-danger' : 'text-muted'}>
          {countChars(value.trim())}/{NICKNAME_MAX}
        </span>
      </div>
    </section>
  )
}
