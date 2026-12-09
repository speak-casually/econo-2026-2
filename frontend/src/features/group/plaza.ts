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

// 세 층까지만 쌓는다(0, 1, 2층). 그 위로 오는 상자는 세 번째 층과 같은 높이에 겹쳐 보인다.
const TOP_LAYER = 2

export function stackLifts(boxes: readonly { spot: Spot; size: BoxSize }[]): number[] {
  const lifts: number[] = []
  const layers: number[] = []
  boxes.forEach((b, i) => {
    let lift = 0
    let layer = 0
    for (let j = 0; j < i; j++) {
      const o = boxes[j]
      const overlaps =
        Math.abs(b.spot.x - o.spot.x) < ((b.size.w + o.size.w) / 2) * OVERLAP_K &&
        Math.abs(b.spot.y - o.spot.y) < ((b.size.d + o.size.d) / 2) * OVERLAP_K
      if (!overlaps) continue
      if (layers[j] < TOP_LAYER) {
        layer = Math.max(layer, layers[j] + 1)
        lift = Math.max(lift, lifts[j] + o.size.h)
      } else {
        layer = TOP_LAYER
        lift = Math.max(lift, lifts[j])
      }
    }
    lifts.push(lift)
    layers.push(layer)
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

// 광장 배치. 가운데 띠(폭 대비 0.6 높이)에 트리가 서고 그 양옆에 네 줄씩 집이 한 채, 띠 위·아래로 네 채씩 줄을
// 번갈아 더한다. 칸은 가로 0.24, 세로 0.15(375px 화면에서 약 82 x 51px)라 이름표까지 넣은 집(64 x 44px)이 30채까지
// 서로 겹치지 않는다. 링으로 두르면 폭이 좁아 옆쪽에서 두 겹이 겹친다(12/6 검증). 위·아래 줄은 최소 한 줄씩 두고,
// 집이 없는 칸에는 장식을 놓는다.
const SIDE_X = [0.13, 0.87]
const SIDE_ROWS = [1, 2, 0, 3]
const ROW_X = [0.38, 0.62, 0.14, 0.86]
const ROW = 0.15
const BAND = 4 * ROW
const MARGIN = 0.1

export type PlazaLayout = {
  // 높이 / 폭
  tall: number
  // 트리 띠 가운데, 높이 대비
  treeY: number
  // 멤버 순서대로 집 자리, 그리고 집이 없는 칸. 둘 다 폭·높이 대비 0~1.
  houses: Spot[]
  free: Spot[]
}

export function plazaLayout(n: number): PlazaLayout {
  const rows = Math.max(2, Math.ceil(Math.max(0, n - 2 * SIDE_ROWS.length) / ROW_X.length))
  const above = Math.ceil(rows / 2)
  const tall = 2 * MARGIN + BAND + rows * ROW
  const bandTop = MARGIN + above * ROW
  // 폭 단위 좌표. 가까운 칸부터: 트리 옆, 그다음 띠에 가까운 줄부터 위·아래 번갈아.
  const cells: { x: number; y: number }[] = []
  for (const r of SIDE_ROWS) for (const x of SIDE_X) cells.push({ x, y: bandTop + (r + 0.5) * ROW })
  for (let k = 0; k < rows; k++) {
    const step = Math.floor(k / 2) + 0.5
    const y = k % 2 === 0 ? bandTop - step * ROW : bandTop + BAND + step * ROW
    for (const x of ROW_X) cells.push({ x, y })
  }
  const spots = cells.map((c) => ({ x: c.x, y: c.y / tall }))
  return { tall, treeY: (bandTop + BAND / 2) / tall, houses: spots.slice(0, n), free: spots.slice(n) }
}
