import { expect, test } from 'vitest'
import { raiseToast } from './toast'

test('a browser without the Popover API shows the toast without throwing', () => {
  const el = {
    matches: () => {
      throw new SyntaxError("':popover-open' is not a valid selector")
    },
  } as unknown as HTMLElement
  expect(() => raiseToast(el)).not.toThrow()
})

test('an open toast is reopened so it sits above a sheet opened since', () => {
  const calls: string[] = []
  const el = {
    matches: () => true,
    hidePopover: () => calls.push('hide'),
    showPopover: () => calls.push('show'),
  } as unknown as HTMLElement
  raiseToast(el)
  expect(calls).toEqual(['hide', 'show'])
})
