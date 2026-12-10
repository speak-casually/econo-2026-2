import { expect, test } from 'vitest'
import { draftFrom, emptyDraft, type GiftBoxInput, type GiftDraft, type GiftPhoto } from './gift'
import { DEFAULT_SPOT } from './boxShape'
import { canEnter, enterStep, FIRST_STEP, LAST_STEP, reachableStep, stepAfter, stepBefore, stepIndex, STEPS, stepProblem } from './wizard'

const letter = (): GiftDraft => ({ ...emptyDraft(), letter: '메리 크리스마스' })

test('the steps run in the planned order, from choosing a box to putting it by the tree', () => {
  expect(STEPS.map((s) => s.label)).toEqual(['상자 고르기', '크기 조절', '면에 그리기', '물품 넣기', '뚜껑 닫기', '트리 옆에 두기'])
  expect(FIRST_STEP).toBe('template')
  expect(LAST_STEP).toBe('place')
})

test('an empty box cannot pass 물품 넣기, and the steps before it are open', () => {
  const empty = emptyDraft()
  expect(stepProblem('fill', empty)).toBe('empty')
  expect(stepAfter('fill', empty)).toBe('fill')
  expect(reachableStep(empty)).toBe('fill')
  expect(canEnter('faces', empty)).toBe(true)
  expect(canEnter('fill', empty)).toBe(true)
  expect(canEnter('lid', empty)).toBe(false)
  expect(canEnter('place', empty)).toBe(false)
})

test('a letter, a photo or a record lets the box through to the end', () => {
  const photo: GiftPhoto = { key: 'a', status: 'ready', preview: null, path: 'me/a.jpg' }
  const drafts: GiftDraft[] = [
    letter(),
    { ...emptyDraft(), photoGroups: [{ key: 'g', frame: 'pola', photos: [photo], at: { x: 0.5, y: 0.5, r: 0 } }] },
    { ...emptyDraft(), music: { videoId: 'E8gmARGvPlI', meta: null } },
  ]
  for (const d of drafts) {
    expect(stepAfter('fill', d)).toBe('lid')
    expect(reachableStep(d)).toBe('place')
    expect(canEnter('place', d)).toBe(true)
  }
})

test('steps other than 물품 넣기 just go on to the next', () => {
  const empty = emptyDraft()
  expect(stepAfter('template', empty)).toBe('size')
  expect(stepAfter('size', empty)).toBe('faces')
  expect(stepAfter('faces', empty)).toBe('fill')
  expect(stepAfter('place', letter())).toBe('place')
  expect(stepBefore('size')).toBe('template')
  expect(stepBefore('template')).toBe('template')
  expect(STEPS.map((s) => stepIndex(s.id))).toEqual([0, 1, 2, 3, 4, 5])
})

test('a photo still uploading holds the box at 물품 넣기 even with a letter', () => {
  const d: GiftDraft = {
    ...letter(),
    photoGroups: [{ key: 'g', frame: 'plain', photos: [{ key: 'a', status: 'uploading', preview: 'blob:a' }], at: { x: 0.5, y: 0.5, r: 0 } }],
  }
  expect(stepAfter('fill', d)).toBe('fill')
  expect(stepProblem('fill', d)).toBe('photo_uploading')
})

test('a stored box with something inside starts out able to reach every step', () => {
  const stored: GiftBoxInput = {
    box_color: 'red',
    ribbon_color: 'gold',
    stickers: [],
    letter: '편지',
    photo_paths: [],
    youtube_id: null,
  }
  expect(reachableStep(draftFrom(stored))).toBe('place')
})

test('a box with no spot gets the spot step 6 shows it at, so it lands where it was seen', () => {
  expect(enterStep('place', letter()).spot).toEqual(DEFAULT_SPOT)
  const moved = { ...letter(), spot: { x: 0.3, y: 0.9 } }
  expect(enterStep('place', moved)).toBe(moved)
  expect(enterStep('lid', letter()).spot).toBeNull()
})
