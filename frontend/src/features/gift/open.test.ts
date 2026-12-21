import { expect, test } from 'vitest'
import {
  boxButtonName,
  buildOpenGroups,
  carolOnPlayerState,
  countdownParts,
  giftContentTabs,
  openFailure,
  openTitle,
  replyFailureMessage,
  reportSettled,
  startingBox,
  stepGiftTab,
  validateReply,
} from './open'

test('openTitle reveals a manito sender and names a designated one', () => {
  expect(openTitle('manito', '서준')).toBe('🎁 마니또는 서준님이었어요')
  expect(openTitle('designated', '민지')).toBe('민지님의 선물')
})

test('openFailure reads the two open_gift codes and nothing else', () => {
  expect(openFailure({ code: 'P0001', message: 'not_opened_yet' })).toBe('not_opened_yet')
  expect(openFailure({ code: 'P0001', message: 'not_recipient' })).toBe('not_recipient')
  expect(openFailure({ code: 'PGRST202', message: 'Could not find the function public.open_gift(p_box_id)' })).toBe('failed')
  expect(openFailure(new TypeError('Failed to fetch'))).toBe('failed')
})

test('the carol pauses while the song plays and resumes on pause or end, not while buffering', () => {
  expect(carolOnPlayerState(1)).toBe('pause')
  expect(carolOnPlayerState(2)).toBe('resume')
  expect(carolOnPlayerState(0)).toBe('resume')
  for (const s of [-1, 3, 5]) expect(carolOnPlayerState(s)).toBeNull()
})

test('a reply is 1 to 50 characters, spaces alone do not count', () => {
  expect(validateReply('   ')).toBe('empty')
  expect(validateReply('고마워')).toBeNull()
  expect(validateReply(` ${'가'.repeat(50)} `)).toBeNull()
  expect(validateReply('가'.repeat(51))).toBe('too_long')
  expect(validateReply('🎄'.repeat(50))).toBeNull()
})

test('a second reply says 이미 답장했어요', () => {
  expect(replyFailureMessage({ code: '23505', message: 'duplicate key value' })).toBe('이미 답장했어요')
  expect(replyFailureMessage({ code: 'PGRST205', message: 'missing' })).toBe('요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요')
})

test('a reply the react deadline policy refused says replies are closed', () => {
  expect(replyFailureMessage({ code: '42501', message: 'new row violates row-level security policy for table "gift_replies"' })).toBe(
    '답장은 마감됐어요',
  )
})

test('the countdown shows days apart from hours, two digits from hours down', () => {
  expect(countdownParts({ h: 86, m: 54, s: 9 })).toEqual([['3', '일'], ['14', '시간'], ['54', '분'], ['09', '초']])
  expect(countdownParts({ h: 0, m: 0, s: 1 })).toEqual([['0', '일'], ['00', '시간'], ['00', '분'], ['01', '초']])
})

test('the report button gives way only once a report is in, mine now or mine from before', () => {
  expect(reportSettled('reported')).toBe(true)
  expect(reportSettled('already')).toBe(true)
  for (const o of ['rate_limited', 'not_recipient', 'not_opened_yet', 'failed', null] as const) expect(reportSettled(o)).toBe(false)
})

test('a received box is named by the word under it first, then what only a screen reader hears', () => {
  const name = (...a: Parameters<typeof boxButtonName>) => {
    const { shown, rest } = boxButtonName(...a)
    return [shown, shown + rest]
  }
  expect(name('manito', '서준', 1, false)).toEqual(['마니또', '마니또 선물 1'])
  expect(name('designated', '민지', 2, true)).toEqual(['민지', '민지님의 선물 2, 열어 봄'])
  expect(name('designated', undefined, 3, false)).toEqual(['선물', '선물 3'])
})

test('startingBox opens the box asked for by link, else picks the first', () => {
  const boxes = [
    { id: 'a', openedAt: null },
    { id: 'b', openedAt: null },
    { id: 'c', openedAt: '2026-12-25T04:00:00Z' },
  ]
  expect(startingBox(boxes, 'b')).toEqual({ id: 'b', open: true })
  expect(startingBox(boxes, null)).toEqual({ id: 'a', open: false })
  expect(startingBox(boxes, 'gone')).toEqual({ id: 'a', open: false })
  expect(startingBox([boxes[2], boxes[0]], null)).toEqual({ id: 'c', open: true })
})

test('buildOpenGroups groups boxes by group, puts non-empty groups first, and prioritizes focusGroupId within its bucket', () => {
  const myGroups = [
    { id: 'g1', name: '강성윤 컴ㄴ온' },
    { id: 'g2', name: '에코노베이션' },
    { id: 'g3', name: '가족' },
    { id: 'g4', name: '동아리' },
  ]
  const boxes = [
    { id: 'b1', groupId: 'g2' },
    { id: 'b2', groupId: 'g4' },
    { id: 'b3', groupId: 'g2' },
    { id: 'stray', groupId: 'unknown' },
  ]
  const undelivered = new Set(['g1', 'g4'])

  const all = buildOpenGroups(myGroups, boxes, undelivered)
  expect(all).toEqual([
    { id: 'g2', name: '에코노베이션', boxes: [{ id: 'b1', groupId: 'g2' }, { id: 'b3', groupId: 'g2' }], undelivered: false },
    { id: 'g4', name: '동아리', boxes: [{ id: 'b2', groupId: 'g4' }], undelivered: true },
    { id: 'g1', name: '강성윤 컴ㄴ온', boxes: [], undelivered: true },
    { id: 'g3', name: '가족', boxes: [], undelivered: false },
  ])

  expect(buildOpenGroups(myGroups, boxes, undelivered, 'g4').map((g) => g.id)).toEqual(['g4', 'g2', 'g1', 'g3'])
  expect(buildOpenGroups(myGroups, boxes, undelivered, 'g3').map((g) => g.id)).toEqual(['g2', 'g4', 'g3', 'g1'])
})

test('giftContentTabs returns only present categories in letter, photo, music order and stepGiftTab wraps', () => {
  expect(giftContentTabs({ letter: '안녕', photoPaths: ['a.jpg'], youtubeId: 'E8gmARGvPlI' })).toEqual(['letter', 'photo', 'music'])
  expect(giftContentTabs({ letter: '안녕', photoPaths: [], youtubeId: 'E8gmARGvPlI' })).toEqual(['letter', 'music'])
  expect(giftContentTabs({ letter: null, photoPaths: ['a.jpg'], youtubeId: null })).toEqual(['photo'])

  const all = ['letter', 'photo', 'music'] as const
  expect(stepGiftTab(all, 'letter', 1)).toBe('photo')
  expect(stepGiftTab(all, 'music', 1)).toBe('letter')
  expect(stepGiftTab(all, 'letter', -1)).toBe('music')
})
