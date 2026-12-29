import { afterEach, describe, expect, it, vi } from 'vitest'
import { guideSeen, markGuideSeen } from './steps'

describe('guideSeen', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is unseen at first and seen once marked, for that account only', () => {
    const entries = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => void entries.set(k, v),
    })
    expect(guideSeen('a')).toBe(false)
    markGuideSeen('a')
    expect(guideSeen('a')).toBe(true)
    expect(guideSeen('b')).toBe(false)
  })

  it('counts as unseen and does not throw when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    })
    expect(guideSeen('a')).toBe(false)
    expect(() => markGuideSeen('a')).not.toThrow()
  })
})
