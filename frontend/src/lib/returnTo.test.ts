import { beforeEach, expect, test, vi } from 'vitest'
import { safeReturnTo } from './returnTo'

beforeEach(() => vi.stubGlobal('location', { origin: 'https://app.test' }))

test.each([
  ['/cards/new', '/cards/new'],
  ['/g/ab12?join=1#top', '/g/ab12?join=1#top'],
  ['//evil.com', '/'],
  ['/\\evil.com', '/'],
  ['/\t/evil.com', '/'],
  ['/\n/evil.com', '/'],
  ['https://evil.com', '/'],
  [null, '/'],
])('safeReturnTo(%j)', (raw, out) => expect(safeReturnTo(raw)).toBe(out))
