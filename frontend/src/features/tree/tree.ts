const SPARKLE_THRESHOLDS = [5, 20, 50] as const

export type SparkleLevel = 0 | 1 | 2 | 3

export const sparkleLevel = (likes: number): SparkleLevel =>
  SPARKLE_THRESHOLDS.filter((min) => likes >= min).length as SparkleLevel

export type Slot = { x: number; y: number }

// Row r of the triangle holds r + 1 slots, so 10 rows give 55 slots for up to 50 cards.
const ROWS: Slot[] = Array.from({ length: 10 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, i) => ({
    x: 50 + (i - row / 2) * 9.5,
    y: 14 + row * 8.2,
  })),
).flat()

// Stepping by 23 (coprime with 55) visits every slot once and spreads a few cards over the whole tree.
export const TREE_SLOTS: Slot[] = ROWS.map((_, i) => ROWS[(i * 23) % ROWS.length])
