import { describe, expect, it } from 'vitest'
import { DEFAULT_SIZE } from '../gift/boxShape'
import { houseSlots, moundScale, splitPile, stackLifts } from './plaza'

describe('splitPile', () => {
  it('최근 40개만 남기고 나머지 수를 센다', () => {
    const boxes = Array.from({ length: 41 }, (_, i) => i)
    const { shown, buried } = splitPile(boxes)
    expect(shown).toHaveLength(40)
    expect(shown[0]).toBe(1)
    expect(buried).toBe(1)
  })
  it('40개 이하면 묻히는 게 없다', () => {
    expect(splitPile([1, 2, 3]).buried).toBe(0)
  })
})

describe('moundScale', () => {
  it('0이면 0, 단조 증가, 상한 1', () => {
    expect(moundScale(0)).toBe(0)
    expect(moundScale(10)).toBeLessThan(moundScale(100))
    expect(moundScale(100)).toBeLessThanOrEqual(1)
    expect(moundScale(5000)).toBe(1)
  })
})

describe('stackLifts', () => {
  const box = (x: number, y: number, h = 100) => ({ spot: { x, y }, size: { ...DEFAULT_SIZE, h } })
  it('같은 자리면 위에 올리고, 떨어져 있으면 바닥에 둔다', () => {
    expect(stackLifts([box(0.5, 0.5), box(0.5, 0.5)])).toEqual([0, 100])
    expect(stackLifts([box(0.2, 0.5), box(0.8, 0.5)])).toEqual([0, 0])
    expect(stackLifts([box(0.5, 0.5), box(0.8, 0.5)])).toEqual([0, 0])
  })
  it('겹친 상자들 중 가장 높은 쪽 위에 올린다', () => {
    expect(stackLifts([box(0.5, 0.5, 100), box(0.5, 0.5, 50), box(0.5, 0.5)])).toEqual([0, 100, 150])
  })
})

describe('houseSlots', () => {
  it.each([1, 2, 8, 30])('%i채: 경계 안, 트리 밖, 서로 떨어져 있고 항상 같다', (n) => {
    const slots = houseSlots(n)
    expect(slots).toHaveLength(n)
    expect(houseSlots(n)).toEqual(slots)
    for (const s of slots) {
      expect(s.x).toBeGreaterThanOrEqual(0.08)
      expect(s.x).toBeLessThanOrEqual(0.92)
      expect(s.y).toBeGreaterThanOrEqual(0.06)
      expect(s.y).toBeLessThanOrEqual(0.97)
      expect(Math.abs(s.x - 0.5) < 0.2 && Math.abs(s.y - 0.45) < 0.2).toBe(false)
    }
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        expect(Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y)).toBeGreaterThanOrEqual(0.12)
  })
})
