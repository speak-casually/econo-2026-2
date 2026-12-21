import { describe, expect, it } from 'vitest'
import { guideSteps } from './steps'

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
