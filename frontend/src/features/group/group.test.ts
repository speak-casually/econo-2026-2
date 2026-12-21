import { beforeEach, expect, test, vi } from 'vitest'
import {
  CREATE_FAILURE_MESSAGE,
  createFailure,
  inviteUrl,
  JOIN_FAILURE_MESSAGE,
  joinFailure,
  rememberPendingJoin,
  takePendingJoin,
  validateGroupName,
} from './group'

test('inviteUrl', () => expect(inviteUrl('https://a.vercel.app', 'ab12cd34')).toBe('https://a.vercel.app/g/ab12cd34'))

test.each([
  ['', 'empty'],
  ['   ', 'empty'],
  ['우리 동아리 크리스마스', null],
  ['가'.repeat(20), null],
  [` ${'가'.repeat(20)}  `, null],
  ['가'.repeat(21), 'too_long'],
  ['🎄'.repeat(20), null],
  ['🎄'.repeat(21), 'too_long'],
])('validateGroupName(%j) = %s', (raw, problem) => expect(validateGroupName(raw)).toBe(problem))

const raised = (message: string) => ({ code: 'P0001', message })

test.each([
  ['group_full', '가득 찼어요'],
  ['deadline_passed', '아쉽지만 선물을 주고받는 시간이 끝났어요'],
  ['invite_not_found', '초대 링크를 찾을 수 없어요'],
  ['service_not_open', '12/21에 열려요'],
  ['not_authenticated', '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요'],
])('join raising %s shows %s', (code, message) => expect(JOIN_FAILURE_MESSAGE[joinFailure(raised(code))]).toBe(message))

test('join failing without a response shows the generic message', () =>
  expect(JOIN_FAILURE_MESSAGE[joinFailure(new TypeError('Failed to fetch'))]).toBe(JOIN_FAILURE_MESSAGE.failed))

test('create failures', () => {
  expect(createFailure(raised('deadline_passed'))).toBe('closed')
  expect(createFailure(raised('manito_box_required'))).toBe('failed')
  expect(createFailure({ code: '42501', message: 'deadline_passed' })).toBe('failed')
  expect(CREATE_FAILURE_MESSAGE.service_not_open).toBe('12/21에 열려요')
  expect(createFailure(raised('service_not_open'))).toBe('service_not_open')
})

test('a create that timed out is told apart, since the group may exist and a retry would make a second one', () =>
  expect(createFailure({ code: '', message: 'TimeoutError: no answer in 15000 ms' })).toBe('timed_out'))

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  })
})

test('?join=1 without pendingJoin does not join', () => expect(takePendingJoin('ab12cd34')).toBe(false))

test('pendingJoin for another code does not join', () => {
  rememberPendingJoin('zz99zz99')
  expect(takePendingJoin('ab12cd34')).toBe(false)
})

test('pendingJoin for this code joins once', () => {
  rememberPendingJoin('ab12cd34')
  expect(takePendingJoin('ab12cd34')).toBe(true)
  expect(takePendingJoin('ab12cd34')).toBe(false)
})

test('create_group that never answers ends as timed_out through the real client', async () => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    ),
  )
  const { REQUEST_TIMEOUT_MS } = await import('../../lib/supabase')
  const { createGroup } = await import('./group')
  const result = createGroup('우리', false).catch((e: unknown) => e)
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
  expect(createFailure(await result)).toBe('timed_out')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
