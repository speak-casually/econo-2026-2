import { rng } from '../../design/art'

const SPARKLE_THRESHOLDS = [5, 20, 50] as const

export type SparkleLevel = 0 | 1 | 2 | 3

export const sparkleLevel = (likes: number): SparkleLevel =>
  SPARKLE_THRESHOLDS.filter((min) => likes >= min).length as SparkleLevel

// The home tree is drawn in this viewBox; ornament positions are in its units.
export const TREE_VIEW = { w: 390, h: 560 }

// How much bigger than its drawing (a 12x16 card) an ornament hangs, so a card reads as a card on a phone.
export const ORNAMENT_SCALE = 2.4

export type TreeSlot = { x: number; y: number; rot: number }

// Rows down the fir, each one half a step off the one above like bricks, so a tag never hangs over the tag or the
// string of its neighbours. Only the rows' slots that fit inside the branches are kept, which sets how many cards hang.
function treeSlots(): TreeSlot[] {
  const r = rng(2026)
  const tag = 12 * ORNAMENT_SCALE
  // A tag's width plus room to tilt; half of it clears a string from the tag above.
  const step = 44
  const rows: number[] = []
  for (let y = 160; y <= 424; y += 44) rows.push(y)
  const out: TreeSlot[] = []
  rows.forEach((y, i) => {
    // Half the branches' width at this height, kept a little inside the art's edge.
    const reach = ((y - 80) / 370) * 150 * 1.05 - tag / 2 - 2
    const shift = (rows.length - 1 - i) % 2 ? step / 2 : 0
    for (let k = -6; k <= 6; k++) {
      const x = 195 + shift + k * step
      if (Math.abs(x - 195) <= reach) out.push({ x: x + (r() - 0.5) * 3, y: y + (r() - 0.5) * 8, rot: (r() - 0.5) * 16 })
    }
  })
  return out
}

export const TREE_SLOTS: TreeSlot[] = treeSlots()

// Cards on the tree, one per slot. The list and the deck use RANDOM_BATCH, so this leaves them alone.
export const TREE_CARD_LIMIT = TREE_SLOTS.length

// The order slots fill in: each next one is the slot farthest from those already taken, starting from the middle of
// the tree, so a few cards spread over the whole of it instead of bunching on one side.
const HANG_ORDER: number[] = (() => {
  const order = [TREE_SLOTS.reduce((best, s, i) => (Math.hypot(s.x - 195, s.y - 300) < Math.hypot(TREE_SLOTS[best].x - 195, TREE_SLOTS[best].y - 300) ? i : best), 0)]
  while (order.length < TREE_SLOTS.length) {
    const gap = (i: number) => Math.min(...order.map((j) => Math.hypot(TREE_SLOTS[i].x - TREE_SLOTS[j].x, TREE_SLOTS[i].y - TREE_SLOTS[j].y)))
    let next = -1
    TREE_SLOTS.forEach((_, i) => {
      if (!order.includes(i) && (next < 0 || gap(i) > gap(next))) next = i
    })
    order.push(next)
  }
  return order
})()

// The card on each slot, null where the slot is empty. Cards past the last slot are left off.
export function hangCards<T>(cards: T[]): (T | null)[] {
  const slots: (T | null)[] = TREE_SLOTS.map(() => null)
  cards.slice(0, TREE_SLOTS.length).forEach((card, i) => (slots[HANG_ORDER[i]] = card))
  return slots
}

// What the 빈 자리 modal says when an empty slot on the home tree is tapped, and what its button is called. The
// button leads where 카드 걸기 leads. null once the tree has closed to someone with no card on it: nothing can be
// hung any more, so the slot offers nothing.
export function emptySlotNote(signedIn: boolean, hasCard: boolean, closed: boolean): { text: string; action: string } | null {
  if (closed && !hasCard) return null
  if (!signedIn) return { text: '로그인하면 이 자리에 내 카드를 걸 수 있어요. 한 사람당 한 장이에요.', action: '로그인하고 카드 걸기' }
  if (hasCard) return { text: '내 카드는 이미 트리에 걸려 있어요. 한 사람당 한 장이에요.', action: '내 카드 보기' }
  return { text: '이 자리에 내 카드를 걸 수 있어요. 한 사람당 한 장이에요.', action: '카드 걸기' }
}

// Used by the group home's small tree: a 3:4 box, the triangle art, and the slots as percent positions in the box.
export const TREE = {
  aspect: 'aspect-[3/4]',
  art: 'absolute inset-x-0 top-[4%] bottom-[6%] bg-tree [clip-path:polygon(50%_0,100%_100%,0_100%)]',
  slots: TREE_SLOTS.map(({ x, y }) => ({ x: (x / TREE_VIEW.w) * 100, y: (y / TREE_VIEW.h) * 100 })),
}
