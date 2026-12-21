export type VillageSheetSnap = 'collapsed' | 'peek' | 'expanded'

export type VillageSheetHeights = {
  collapsed: number
  peek: number
  expanded: number
}

const FLICK_VELOCITY = 0.35

const SNAPS: readonly VillageSheetSnap[] = ['collapsed', 'peek', 'expanded']

const FLICK_DOWN: Record<VillageSheetSnap, VillageSheetSnap> = {
  expanded: 'peek',
  peek: 'collapsed',
  collapsed: 'collapsed',
}

const FLICK_UP: Record<VillageSheetSnap, VillageSheetSnap> = {
  collapsed: 'peek',
  peek: 'expanded',
  expanded: 'expanded',
}

const CYCLE_NEXT: Record<VillageSheetSnap, VillageSheetSnap> = {
  collapsed: 'peek',
  peek: 'collapsed',
  expanded: 'peek',
}

export function sheetTranslateY(snap: VillageSheetSnap, h: VillageSheetHeights): number {
  return Math.max(0, h.expanded - h[snap])
}

export function clampSheetY(y: number, h: VillageSheetHeights): number {
  const max = Math.max(0, h.expanded - h.collapsed)
  return Math.min(max, Math.max(0, y))
}

export function settleSheetSnap(
  currentY: number,
  velocityY: number,
  from: VillageSheetSnap,
  h: VillageSheetHeights,
): VillageSheetSnap {
  const expandedY = sheetTranslateY('expanded', h)
  const peekY = sheetTranslateY('peek', h)
  const collapsedY = sheetTranslateY('collapsed', h)

  if (velocityY >= FLICK_VELOCITY) {
    if (currentY >= (peekY + collapsedY) / 2) return 'collapsed'
    return FLICK_DOWN[from]
  }
  if (velocityY <= -FLICK_VELOCITY) {
    if (currentY <= (expandedY + peekY) / 2) return 'expanded'
    return FLICK_UP[from]
  }

  let best: VillageSheetSnap = SNAPS[0]
  let bestDist = Math.abs(sheetTranslateY(best, h) - currentY)
  for (let i = 1; i < SNAPS.length; i++) {
    const candidate = SNAPS[i]
    const dist = Math.abs(sheetTranslateY(candidate, h) - currentY)
    if (dist < bestDist) {
      best = candidate
      bestDist = dist
    }
  }
  return best
}

export function cycleSheetSnap(from: VillageSheetSnap): VillageSheetSnap {
  return CYCLE_NEXT[from]
}
