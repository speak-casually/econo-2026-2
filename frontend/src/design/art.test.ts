import { afterEach, expect, test, vi } from 'vitest'
import { esc, gift, house, icon, motif, rng, snow, svgRoot } from './art'

afterEach(() => vi.unstubAllGlobals())

// A browser with a frame clock the test advances, a reduced-motion switch and a tab that can be hidden.
function fakeBrowser(reduced: boolean) {
  let frames = new Map<number, FrameRequestCallback>()
  let id = 0
  const reduce = new EventTarget() as EventTarget & { matches: boolean }
  reduce.matches = reduced
  const doc = new EventTarget() as EventTarget & { hidden: boolean }
  doc.hidden = false
  vi.stubGlobal('matchMedia', () => reduce)
  vi.stubGlobal('document', doc)
  vi.stubGlobal('devicePixelRatio', 1)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++id, cb), id))
  vi.stubGlobal('cancelAnimationFrame', (n: number) => frames.delete(n))
  const draws = vi.fn()
  const ctx = { setTransform() {}, clearRect: draws, beginPath() {}, arc() {}, fill() {} }
  const canvas = { clientWidth: 300, clientHeight: 300, getContext: () => ctx } as unknown as HTMLCanvasElement
  return {
    canvas,
    draws,
    // Runs one frame; returns how many loops were waiting for it.
    tick(t: number) {
      const due = frames
      frames = new Map()
      for (const cb of due.values()) cb(t)
      return due.size
    },
    setReduced(on: boolean) {
      reduce.matches = on
      reduce.dispatchEvent(new Event('change'))
    },
    setHidden(on: boolean) {
      doc.hidden = on
      doc.dispatchEvent(new Event('visibilitychange'))
    },
  }
}

test('under reduced motion the snow is one still frame and no frame loop runs, until motion is allowed again', () => {
  const b = fakeBrowser(true)
  const stop = snow(b.canvas)
  expect(b.draws).toHaveBeenCalledTimes(1)
  expect(b.tick(16)).toBe(0)
  b.setReduced(false)
  expect(b.tick(32)).toBe(1)
  expect(b.tick(48)).toBe(1)
  b.setReduced(true)
  expect(b.tick(64)).toBe(0)
  stop()
})

test('the snow stops while the tab is hidden, comes back when it is shown, and stops for good on unmount', () => {
  const b = fakeBrowser(false)
  const stop = snow(b.canvas)
  expect(b.tick(16)).toBe(1)
  b.setHidden(true)
  expect(b.tick(32)).toBe(0)
  b.setHidden(false)
  expect(b.tick(48)).toBe(1)
  stop()
  expect(b.tick(64)).toBe(0)
  b.setHidden(false)
  expect(b.tick(80)).toBe(0)
})

test('the same seed draws the same picture', () => {
  expect(house(7, '#8a2f2a')).toBe(house(7, '#8a2f2a'))
  expect(house(7, '#8a2f2a')).not.toBe(house(8, '#8a2f2a'))
  const a = rng(42)
  const b = rng(42)
  expect([a(), a(), a()]).toEqual([b(), b(), b()])
})

test('a colour or drawing from the database cannot break out of its attribute', () => {
  const attack = '"/><script>alert(1)</script>'
  for (const svg of [gift(attack, attack, 64, 1, attack), house(1, attack), motif('sled', attack)]) {
    expect(svg).not.toContain('<script>')
    expect(svg).toContain(esc(attack))
  }
})

test('a drawing is painted on both the box and the lid', () => {
  expect(gift('#c63428', '#e6b84c', 64, 1, 'data:image/png;base64,AA').match(/<image /g)).toHaveLength(2)
  expect(gift('#c63428', '#e6b84c')).not.toContain('<image')
})

test('svgRoot splits a whole svg and leaves a fragment alone', () => {
  expect(svgRoot(icon.back)).toEqual({
    attrs: {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    },
    inner: '<path d="M15 5l-7 7 7 7"/>',
  })
  expect(svgRoot('<g><path d="M0 0"/></g>')).toBeNull()
})
