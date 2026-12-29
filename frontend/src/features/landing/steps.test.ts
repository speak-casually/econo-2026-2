import { expect, test } from 'vitest'
import { LANDING_HERO, LANDING_STEPS } from './steps'

test('defines the four storybook steps in order with valid minwha SVG markup', () => {
  expect(LANDING_STEPS.map((s) => s.id)).toEqual(['village', 'house-cards', 'pouches', 'opening'])
  for (const step of LANDING_STEPS) {
    expect(step.badge).toMatch(/^STEP [1-4] · /)
    expect(step.title.length).toBeGreaterThan(0)
    expect(step.text.length).toBeGreaterThan(0)
    expect(step.art).toMatch(/^<svg aria-hidden="true" viewBox="0 10 300 222"/)
    expect(step.art).toContain('filter="url(#crayon)"')
    expect(step.art.endsWith('</svg>')).toBe(true)
  }
})

test('hero and step copy match the group-opening and in-house card model without fixed holiday or auto-reworded terms', () => {
  expect(LANDING_HERO).toEqual({
    brand: 'Eveday',
    subtitle: '우리가 정한 날, 함께 여는 복주머니',
    description: '친구들과 마을을 만들고, 집 안에서 카드를 나누며 그날을 기다려요',
    ctaLabel: '로그인하기',
  })

  const allCopy = [
    LANDING_HERO.subtitle,
    LANDING_HERO.description,
    ...LANDING_STEPS.flatMap((s) => [s.badge, s.title, s.text]),
  ].join('\n')

  for (const required of ['개봉일', '소나무', '카드', '댓글', '복주머니', '마니또']) {
    expect(allCopy).toContain(required)
  }
  for (const forbidden of ['설날', '크리스마스', '모두의 소나무', '공개 트리', '상자', '트리', '크레파스']) {
    expect(allCopy).not.toContain(forbidden)
  }
})
