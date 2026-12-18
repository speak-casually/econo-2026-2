import { expect, test } from 'vitest'
import { canGoTo, currentStep, followingStep, goToStep, goToStepId, nextStep, previousStep, startSteps } from './steps'

test('a new gift starts at 받는 사람; an edit and an entry box start at 상자', () => {
  expect(startSteps('new').steps).toEqual(['to', 'box', 'deco', 'inside', 'check'])
  expect(currentStep(startSteps('new'))).toBe('to')
  for (const flow of ['edit', 'entry'] as const) {
    expect(startSteps(flow).steps).toEqual(['box', 'deco', 'inside', 'check'])
    expect(currentStep(startSteps(flow))).toBe('box')
  }
})

test('a new gift opens steps one at a time, and a step once opened stays reachable', () => {
  let s = startSteps('new')
  expect([0, 1, 2, 3, 4].map((i) => canGoTo(s, i))).toEqual([true, false, false, false, false])
  expect(goToStep(s, 3)).toBe(s)
  s = nextStep(nextStep(s))
  expect(currentStep(s)).toBe('deco')
  expect(followingStep(s)).toBe('inside')
  s = previousStep(previousStep(s))
  expect(currentStep(s)).toBe('to')
  expect([0, 1, 2, 3, 4].map((i) => canGoTo(s, i))).toEqual([true, true, true, false, false])
  expect(currentStep(goToStep(s, 2))).toBe('deco')
})

test('an edit can jump to any step from the start; an entry box cannot', () => {
  expect(currentStep(goToStep(startSteps('edit'), 3))).toBe('check')
  expect(currentStep(goToStep(startSteps('entry'), 3))).toBe('box')
})

test('next stops at 확인 and previous stops at the first step', () => {
  let s = startSteps('entry')
  for (let i = 0; i < 10; i++) s = nextStep(s)
  expect(currentStep(s)).toBe('check')
  expect(followingStep(s)).toBeNull()
  for (let i = 0; i < 10; i++) s = previousStep(s)
  expect(currentStep(s)).toBe('box')
})

test('a box that came back mid-save lands on 확인 with every step open', () => {
  const s = startSteps('new', { atCheck: true })
  expect(currentStep(s)).toBe('check')
  expect(canGoTo(s, 0)).toBe(true)
})

test('고치기 goes to a step by name, and ignores one the flow does not have', () => {
  const s = startSteps('edit', { atCheck: true })
  expect(currentStep(goToStepId(s, 'deco'))).toBe('deco')
  expect(goToStepId(s, 'to')).toBe(s)
  expect(goToStep(s, 1.5)).toBe(s)
})
