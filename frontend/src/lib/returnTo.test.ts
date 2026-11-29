import { expect, test } from 'vitest'
import { safeReturnTo } from './returnTo'

test.each([
  ['/cards/new', '/cards/new'],
  ['//evil.com', '/'],
  ['/\\evil.com', '/'],
  ['https://evil.com', '/'],
  [null, '/'],
])('safeReturnTo(%s)', (raw, out) => expect(safeReturnTo(raw)).toBe(out))
