import { expect, test } from 'vitest'
import { LANDING_HERO, LANDING_STEPS } from './steps'

test('defines the four storybook steps in order with Korean seal labels and valid minwha SVG markup', () => {
  expect(LANDING_STEPS.map((s) => s.id)).toEqual(['village', 'pouches', 'house-cards', 'opening'])
  expect(LANDING_STEPS.map((s) => s.seal)).toEqual(['첫째', '둘째', '셋째', '넷째'])
  for (const step of LANDING_STEPS) {
    expect(step.label.length).toBeGreaterThan(0)
    expect(step.title.length).toBeGreaterThan(0)
    expect(step.text.length).toBeGreaterThan(0)
    expect(step.art).toMatch(/^<svg aria-hidden="true" viewBox="0 10 300 222"/)
    expect(step.art).toContain('filter="url(#crayon)"')
    expect(step.art.endsWith('</svg>')).toBe(true)
  }
})

test('hero and step copy match the group-opening, gift-first, and in-house card flow without fixed holiday or English STEP labels', () => {
  expect(LANDING_HERO).toEqual({
    brand: 'Eveday',
    subtitle: '우리가 정한 날, 함께 여는 복주머니',
    description: '집 안에서 선물과 카드를 나누며 그날을 기다려요',
    ctaLabel: '로그인하기',
  })

  const [, giftStep, cardStep, openStep] = LANDING_STEPS
  expect(`${giftStep.title} ${giftStep.text}`).toContain('선물')
  expect(`${giftStep.title} ${giftStep.text}`).toContain('편지·사진·기프티콘·노래를 담아')
  expect(`${giftStep.title} ${giftStep.text}`).toContain('복주머니')
  expect(`${cardStep.title} ${cardStep.text}`).toContain('카드')
  expect(`${cardStep.title} ${cardStep.text}`).toContain('댓글')
  expect(giftStep.art).toMatch(/<rect x="116" y="94"[^>]*\/><path d="M106 108/)
  expect(openStep.art).toMatch(/<rect x="144" y="103"[^>]*\/><path d="M128 118/)

  const allCopy = [
    LANDING_HERO.subtitle,
    LANDING_HERO.description,
    ...LANDING_STEPS.flatMap((s) => [s.seal, s.label, s.title, s.text]),
  ].join('\n')

  for (const required of ['개봉일', '선물', '소나무', '카드', '댓글', '복주머니', '마니또']) {
    expect(allCopy).toContain(required)
  }
  for (const forbidden of ['STEP', '설날', '크리스마스', '모두의 소나무', '공개 트리', '상자', '트리', '크레파스']) {
    expect(allCopy).not.toContain(forbidden)
  }
})
