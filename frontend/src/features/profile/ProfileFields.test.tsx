import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { AvatarField, NicknameField } from './ProfileFields'
import { NICKNAME_MAX } from './profile'

const input = (props: Partial<Parameters<typeof NicknameField>[0]>) =>
  renderToStaticMarkup(<NicknameField value="겨울" hint="힌트" readOnly={false} onChange={() => {}} {...props} />).match(/<input[^>]*>/)![0]

test('a fine nickname is described by its hint only and not marked invalid', () => {
  const html = input({})
  expect(html).toContain('aria-describedby="nickname-hint"')
  expect(html).not.toContain('aria-invalid')
})

test('a message about the nickname marks it invalid and is read before the hint', () => {
  const html = input({ errorId: 'profile-error' })
  expect(html).toContain('aria-invalid="true"')
  expect(html).toContain('aria-describedby="profile-error nickname-hint"')
})

test('a nickname over the limit is marked invalid', () => {
  expect(input({ value: '가'.repeat(NICKNAME_MAX + 1) })).toContain('aria-invalid="true"')
})

const avatar = (isDefault: boolean) =>
  renderToStaticMarkup(
    <AvatarField
      src={isDefault ? null : 'x.jpg'}
      nickname="겨울"
      isDefault={isDefault}
      uploadLabel="사진 올리기"
      defaultLabel="기본 이미지로"
      picking={false}
      disabled={false}
      onFile={() => {}}
      onDefault={() => {}}
    />,
  )

test('with no photo there is nothing to skip: only the upload button shows', () => {
  expect(avatar(true)).toContain('사진 올리기')
  expect(avatar(true)).not.toContain('기본 이미지로')
})

test('a picked photo can be taken back off to the default image', () => {
  expect(avatar(false)).toContain('기본 이미지로')
})
