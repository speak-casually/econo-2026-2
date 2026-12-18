import { expect, test } from 'vitest'
import { carolOnFrom, carolPressed, pauseCarol, resumeCarol, shouldPlay, toggleCarol, type CarolState } from './carol'

const playing: CarolState = { on: true, pausedBy: new Set() }

test('toggle turns the carol on and off', () => {
  const off: CarolState = { on: false, pausedBy: new Set() }
  expect(shouldPlay(off)).toBe(false)
  expect(shouldPlay(toggleCarol(off))).toBe(true)
  expect(shouldPlay(toggleCarol(toggleCarol(off)))).toBe(false)
})

test('the same reason paused twice resumes with one resume', () => {
  const paused = pauseCarol(pauseCarol(playing, 'youtube'), 'youtube')
  expect(shouldPlay(paused)).toBe(false)
  expect(shouldPlay(resumeCarol(paused, 'youtube'))).toBe(true)
})

test('playback waits until every reason resumes', () => {
  const paused = resumeCarol(pauseCarol(pauseCarol(playing, 'a'), 'b'), 'a')
  expect(shouldPlay(paused)).toBe(false)
  expect(shouldPlay(resumeCarol(paused, 'b'))).toBe(true)
})

test('resuming a reason that never paused changes nothing', () => {
  expect(shouldPlay(resumeCarol(pauseCarol(playing, 'a'), 'b'))).toBe(false)
})

test('turning the carol on while paused stays silent until the pause ends', () => {
  const off: CarolState = { on: false, pausedBy: new Set() }
  const pausedThenOn = toggleCarol(pauseCarol(off, 'youtube'))
  expect(shouldPlay(pausedThenOn)).toBe(false)
  expect(shouldPlay(resumeCarol(pausedThenOn, 'youtube'))).toBe(true)
})

test('the bell reads pressed only when a tap would switch the carol off', () => {
  expect(carolPressed(playing, true)).toBe(true)
  // On but autoplay-blocked: the tap starts playback, so it is not pressed yet.
  expect(carolPressed(playing, false)).toBe(false)
  expect(carolPressed(pauseCarol(playing, 'youtube'), false)).toBe(true)
  expect(carolPressed({ on: false, pausedBy: new Set() }, false)).toBe(false)
})

test('the carol starts on unless the bell switched it off', () => {
  expect(carolOnFrom(null)).toBe(true)
  expect(carolOnFrom('on')).toBe(true)
  expect(carolOnFrom('off')).toBe(false)
})
