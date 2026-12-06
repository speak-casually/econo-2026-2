import { clampSpot, type BoxSize, type Spot } from '../gift/boxShape'

// 광장에 3D로 세우는 상자는 가장 최근 것만, 나머지는 선물 더미 언덕으로 접는다.
export const PILE_RECENT = 40

export function splitPile<T>(boxes: readonly T[]): { shown: T[]; buried: number } {
  const buried = Math.max(0, boxes.length - PILE_RECENT)
  return { shown: boxes.slice(buried), buried }
}

// 언덕은 처음엔 빨리 자라다 900개쯤에서 최대 크기가 된다.
export const moundScale = (buried: number): number => Math.min(1, Math.sqrt(buried / 900))

// 바닥 겹침 판정 상수. spot은 0~1 좌표, 상자 크기는 px라서 px를 좌표로 바꾸는 값이다.
// 트리 아래 영역 폭(약 600px)에 맞춰, 기본 상자(150x120)는 같은 자리면 겹치고 0.3 떨어지면 안 겹친다.
const OVERLAP_K = 0.0017

export function stackLifts(boxes: readonly { spot: Spot; size: BoxSize }[]): number[] {
  const lifts: number[] = []
  boxes.forEach((b, i) => {
    let lift = 0
    let tallest = 0
    for (let j = 0; j < i; j++) {
      const o = boxes[j]
      const overlaps =
        Math.abs(b.spot.x - o.spot.x) < ((b.size.w + o.size.w) / 2) * OVERLAP_K &&
        Math.abs(b.spot.y - o.spot.y) < ((b.size.d + o.size.d) / 2) * OVERLAP_K
      if (overlaps) {
        lift = Math.max(lift, lifts[j] + o.size.h)
        tallest = Math.max(tallest, o.size.h)
      }
    }
    // 세 층까지만 쌓는다. 그 위로 오는 상자는 세 번째 층에 걸쳐 겹쳐 보인다.
    lifts.push(Math.min(lift, 2 * tallest))
  })
  return lifts
}

// 자리 없는 상자가 차례로 쓰는 자리: 트리 아래 영역 앞쪽 가운데에서 해바라기 씨처럼(황금각) 퍼져 나간다.
// 60곳이 모두 달라서 40개가 같은 자리에 탑을 쌓지 않는다. 60개를 넘으면 처음부터 다시 쓴다.
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const AUTO_SPOTS: readonly Spot[] = Array.from({ length: 60 }, (_, k) => {
  const r = Math.sqrt((k + 0.5) / 60)
  const a = k * GOLDEN_ANGLE + Math.PI / 2
  return clampSpot({ x: 0.5 + 0.4 * r * Math.cos(a), y: 0.6 + 0.33 * r * Math.sin(a) })
})

// 상자마다 자리 하나, 주어진 순서대로. 자리가 있으면 그대로, 없으면 다음 자동 자리.
export function pileSpots(boxes: readonly { spot: Spot | null }[]): Spot[] {
  let auto = 0
  return boxes.map((b) => b.spot ?? AUTO_SPOTS[auto++ % AUTO_SPOTS.length])
}

// 트리(0.5, 0.45) 둘레의 타원 링 두 겹. 안쪽 링부터 채운다.
// 링 중심을 아래로 0.07 내려 아래쪽 여백(0.97까지)을 쓰고, 30채가 경계 안에 들도록 반지름을 정했다.
const RINGS = [
  { count: 8, rx: 0.3, ry: 0.3 },
  { count: 22, rx: 0.42, ry: 0.45 },
]

export function houseSlots(n: number): Spot[] {
  const slots: Spot[] = []
  for (const { count, rx, ry } of RINGS) {
    for (let i = 0; i < count && slots.length < n; i++) {
      // 타원은 위·아래가 납작해 같은 각도 간격이면 거기서 이웃이 가장 붙으므로, 그쪽 간격을 살짝 늘린다.
      const t = (2 * Math.PI * i) / count
      const a = t + 0.03 * Math.sin(2 * t) - Math.PI / 2
      slots.push({ x: 0.5 + rx * Math.cos(a), y: 0.52 + ry * Math.sin(a) })
    }
  }
  return slots
}
