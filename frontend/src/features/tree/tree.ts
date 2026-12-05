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

// The tree's look in one place. For an illustration, set art to absolute inset-0 classes with an arbitrary
// background-image url for the file plus bg-contain bg-no-repeat, set aspect to the image's ratio,
// and retune the slots, which are percent positions of the ornaments inside the aspect box.
export const TREE = {
  aspect: 'aspect-[3/4]',
  art: 'absolute inset-x-0 top-[4%] bottom-[6%] bg-tree [clip-path:polygon(50%_0,100%_100%,0_100%)]',
  slots: SLOTS,
}

// Cards on the tree. The list and the deck use RANDOM_BATCH, so trimming this for the art leaves them alone.
export const TREE_CARD_LIMIT = 50
