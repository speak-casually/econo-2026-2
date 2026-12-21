import { afterEach, describe, expect, it, vi } from 'vitest'
import { guideSeen, guideSteps, markGuideSeen } from './steps'

describe('guideSteps', () => {
  it('names the open time from app_config', () => {
    const steps = guideSteps(new Date('2026-12-25T03:25:00Z'))
    expect(steps).toHaveLength(4)
    expect(steps[0].text).toContain('12/25 12:25')
    expect(steps[3].text).toBe('12/25 12:25에 모든 선물이 함께 열려요')
  })

  it('leaves the time out when app_config is unknown', () => {
    const steps = guideSteps(null)
    expect(steps.map((s) => s.text).join()).not.toMatch(/\d+\/\d+/)
  })
})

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
