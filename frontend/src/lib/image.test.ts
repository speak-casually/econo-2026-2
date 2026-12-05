import { expect, test } from 'vitest'
import { fitWithin } from './image'

test.each([
  [4000, 3000, 512, { width: 512, height: 384 }],
  [3000, 4000, 512, { width: 384, height: 512 }],
  [512, 512, 512, { width: 512, height: 512 }],
  [200, 100, 512, { width: 200, height: 100 }],
  [10000, 1, 512, { width: 512, height: 1 }],
])('fitWithin(%i, %i, %i)', (w, h, max, size) => expect(fitWithin(w, h, max)).toEqual(size))
