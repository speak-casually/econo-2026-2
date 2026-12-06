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
const SLOTS: Slot[] = ROWS.map((_, i) => ROWS[(i * 23) % ROWS.length])

// The tree's box and where cards hang in it, as percents of the box. TreeArt draws the tree to fit these.
export const TREE = {
  aspect: 'aspect-[3/4]',
  slots: SLOTS,
}

// Cards on the tree. The list and the deck use RANDOM_BATCH, so trimming this for the art leaves them alone.
export const TREE_CARD_LIMIT = 50
