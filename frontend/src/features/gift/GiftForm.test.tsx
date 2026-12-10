import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AuthContext } from '../../auth/auth'
import { NotifySheetContext } from '../notify/notify'
import { applyTemplate, emptyDraft, type GiftDraft } from './gift'
import { GiftForm, type EditorMode } from './GiftForm'
import { FillStep } from './steps/FillStep'
import { PlaceStep } from './steps/PlaceStep'
import { DEFAULT_SIZE } from './boxShape'
import { TemplateStep } from './steps/TemplateStep'


const auth = { session: { user: { id: 'me' } }, profile: null, loading: false, error: false, refreshProfile: async () => {} } as never
const friend = { userId: 'f', nickname: '산타', avatarPath: null }

const newMode: EditorMode = { kind: 'new', groupId: 'g', groupName: '우리 동아리', recipient: friend, hasManito: false, prompt: null as never, neighbors: [] }
const entryMode: EditorMode = { kind: 'entry', draftKey: 'giftEntry:me:create', deadlineMessage: '마감', submit: async () => {}, cancel: () => {} }

const form = (mode: EditorMode, initial: GiftDraft, readOnly = false) =>
  renderToStaticMarkup(
    <AuthContext value={auth}>
      <NotifySheetContext value={{ open: async () => true, closes: 0 }}>
        <MemoryRouter>
          <GiftForm mode={mode} initial={initial} initialKind="designated" readOnly={readOnly} />
        </MemoryRouter>
      </NotifySheetContext>
    </AuthContext>,
  )

const text = (markup: string) => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const stepButton = (markup: string, n: number, label: string) => markup.match(new RegExp(`<button[^>]*aria-label="${n}단계 ${label}"[^>]*>`))?.[0] ?? ''

const stepProps = { draft: emptyDraft(), edit: () => {}, rotY: -32, onRotate: () => {} }
const noEdit = { edit: () => {}, userId: 'me' }

test('a new box starts on step 1 with the recipient choice, and the steps past 물품 넣기 are shut', () => {
  const markup = form(newMode, emptyDraft())
  expect(text(markup)).toContain('기본 상자를 골라요')
  expect(text(markup)).toContain('산타님에게')
  expect(stepButton(markup, 1, '상자 고르기')).toContain('aria-current="step"')
  expect(stepButton(markup, 4, '물품 넣기')).not.toContain(' disabled=""')
  expect(stepButton(markup, 5, '뚜껑 닫기')).toContain(' disabled=""')
  expect(stepButton(markup, 6, '트리 옆에 두기')).toContain(' disabled=""')
})

test('a box with a letter in it can reach every step', () => {
  const markup = form(newMode, { ...emptyDraft(), letter: '편지' })
  for (const [n, label] of [[5, '뚜껑 닫기'], [6, '트리 옆에 두기']] as const) expect(stepButton(markup, n, label)).not.toContain(' disabled=""')
})

test('entry mode says the gift goes to a random friend and keeps 취소', () => {
  const markup = form(entryMode, emptyDraft())
  expect(text(markup)).toContain('랜덤으로 가요')
  expect(text(markup)).toContain('취소')
  expect(text(markup)).not.toContain('님에게')
})

test('after the deadline the box is shown as it stands, with its letter, and cannot be edited', () => {
  const markup = form({ ...newMode }, { ...emptyDraft(), letter: '마감 직전의 편지' }, true)
  expect(text(markup)).toContain('마감돼서 더 고칠 수 없어요')
  expect(markup).toContain('마감 직전의 편지')
  expect(markup).not.toContain('만드는 순서')
  expect(markup).not.toContain('보내기')
})

test('the template that matches the box colors is the one marked as chosen', () => {
  const markup = renderToStaticMarkup(<TemplateStep {...stepProps} draft={applyTemplate(emptyDraft(), 'night')} />)
  const pressed = [...markup.matchAll(/<button[^>]*aria-pressed="true"[^>]*>(.*?)<\/button>/g)].map((m) => text(m[1]).trim())
  expect(pressed).toEqual(['밤하늘'])
})

test('an empty box invites the first thing, and the photo button is there only where photos are allowed', () => {
  const empty = renderToStaticMarkup(<FillStep draft={emptyDraft()} allowPhotos {...noEdit} />)
  expect(text(empty)).toContain('아직 비어 있어요')
  expect(text(empty)).toContain('편지')
  expect(text(empty)).toContain('사진 0/5')
  expect(text(empty)).toContain('음반')
  const entry = renderToStaticMarkup(<FillStep draft={emptyDraft()} allowPhotos={false} {...noEdit} />)
  expect(text(entry)).not.toContain('사진')
})

test('what is in the box lies in the tray as buttons that can be dragged or moved with the arrow keys', () => {
  const draft: GiftDraft = {
    ...emptyDraft(),
    letter: '편지',
    music: { videoId: 'E8gmARGvPlI', meta: null },
    photoGroups: [{ key: 'g', frame: 'pola', photos: [{ key: 'a', status: 'ready', preview: null, path: 'me/a.jpg' }], at: { x: 0.5, y: 0.5, r: 0 } }],
  }
  const markup = renderToStaticMarkup(<FillStep draft={draft} allowPhotos {...noEdit} />)
  for (const label of ['편지', '폴라로이드 사진', '음반']) expect(markup).toContain(`aria-label="${label}`)
  expect(markup.match(/방향키로 옮겨요/g)).toHaveLength(3)
  expect(text(markup)).not.toContain('아직 비어 있어요')
})

test('step 6 sets the box around the plaza tree among every box in the group', () => {
  const look = (id: string) => ({ id, boxColor: 'red', ribbonColor: 'gold', stickers: [], size: DEFAULT_SIZE, faces: {}, spot: null })
  const markup = renderToStaticMarkup(<PlaceStep {...stepProps} neighbors={[look('a'), look('b'), look('c')]} />)
  expect(markup.match(/data-testid="plaza-box"/g)).toHaveLength(3)
  expect(markup).toContain('fill-tree')
  expect(text(markup)).toContain('광장 가운데 트리 둘레에 놓여요. 끌어서 놓거나 방향키로 옮겨요.')
})
