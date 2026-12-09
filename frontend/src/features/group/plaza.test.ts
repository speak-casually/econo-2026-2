import { describe, expect, it } from 'vitest'
import { DEFAULT_SIZE, SPOT_BOUNDS } from '../gift/boxShape'
import { clearOfTree, moundScale, plazaLayout, pileSpots, splitPile, stackLifts, TREE_SHARE, TRUNK } from './plaza'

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
  it('세 층까지만 쌓는다', () => {
    const lifts = stackLifts(Array.from({ length: 10 }, () => box(0.5, 0.5)))
    expect(Math.max(...lifts)).toBeLessThanOrEqual(200)
  })
  it('층은 높이가 아니라 개수로 센다: 높은 상자 위로 낮은 상자 다섯 개도 세 층', () => {
    const lifts = stackLifts([box(0.5, 0.5, 200), ...Array.from({ length: 5 }, () => box(0.5, 0.5, 80))])
    expect(lifts).toEqual([0, 200, 280, 280, 280, 280])
    expect(new Set(lifts).size).toBe(3)
  })
})

describe('plazaLayout', () => {
  // 375px 화면의 광장 폭(좌우 여백 16px씩)과 이름표까지 넣은 집 한 채의 터치 영역.
  const W = 343
  const HOUSE = { w: 64, h: 44 }
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))('%i채: 광장 안, 트리 띠 밖, 터치 영역이 서로 겹치지 않는다', (n) => {
    const { tall, treeY, houses } = plazaLayout(n)
    const H = W * tall
    expect(houses).toHaveLength(n)
    const box = (s: { x: number; y: number }) => ({ l: s.x * W - HOUSE.w / 2, r: s.x * W + HOUSE.w / 2, t: s.y * H - HOUSE.h / 2, b: s.y * H + HOUSE.h / 2 })
    for (const s of houses) {
      const { l, r, t, b } = box(s)
      expect(l).toBeGreaterThanOrEqual(0)
      expect(r).toBeLessThanOrEqual(W)
      expect(t).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThanOrEqual(H)
      // 트리와 상자 더미(폭 40%, 높이는 폭의 0.5쯤)가 서는 곳
      expect(Math.abs(s.x - 0.5) * W < 0.2 * W + HOUSE.w / 2 && Math.abs(s.y - treeY) * H < 0.25 * W).toBe(false)
    }
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const a = box(houses[i])
        const c = box(houses[j])
        expect(a.r <= c.l || c.r <= a.l || a.b <= c.t || c.b <= a.t).toBe(true)
      }
  })
  it('집이 없는 칸이 남아 장식을 놓을 수 있고, 배치는 항상 같다', () => {
    expect(plazaLayout(1).free.length).toBeGreaterThan(0)
    expect(plazaLayout(30)).toEqual(plazaLayout(30))
  })
})

describe('pileSpots', () => {
  it('자리 없는 상자 40개는 모두 다른 자리, 경계 안, 트리 뒤에 숨지 않고, 항상 같다', () => {
    const boxes = Array.from({ length: 40 }, () => ({ spot: null }))
    const spots = pileSpots(boxes)
    expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(40)
    for (const s of spots) {
      expect(s.x).toBeGreaterThanOrEqual(SPOT_BOUNDS.x[0])
      expect(s.x).toBeLessThanOrEqual(SPOT_BOUNDS.x[1])
      expect(s.y).toBeGreaterThanOrEqual(SPOT_BOUNDS.y[0])
      expect(s.y).toBeLessThanOrEqual(SPOT_BOUNDS.y[1])
      // 밑동보다 뒤라면 트리 폭 밖에 있다.
      if (s.y <= TRUNK.y) expect(Math.abs(s.x - 0.5)).toBeGreaterThan(TREE_SHARE / 2)
    }
    expect(pileSpots(boxes)).toEqual(spots)
  })
  it('자리가 있으면 그대로 둔다', () => {
    expect(pileSpots([{ spot: { x: 0.2, y: 0.3 } }, { spot: null }])[0]).toEqual({ x: 0.2, y: 0.3 })
  })
  it('트리 뒤에 숨는 자리는 트리 폭 밖으로 옆으로 민다', () => {
    const [left, right] = pileSpots([{ spot: { x: 0.45, y: 0.2 } }, { spot: { x: 0.55, y: 0.2 } }])
    expect(left.y).toBe(0.2)
    expect(left.x).toBeLessThan(0.5 - TREE_SHARE / 2)
    expect(right.x).toBeGreaterThan(0.5 + TREE_SHARE / 2)
  })
})

describe('clearOfTree', () => {
  it('트리 앞이나 트리 폭 밖은 그대로 둔다', () => {
    expect(clearOfTree({ x: 0.5, y: 0.6 })).toEqual({ x: 0.5, y: 0.6 })
    expect(clearOfTree({ x: 0.1, y: 0.2 })).toEqual({ x: 0.1, y: 0.2 })
  })
})
