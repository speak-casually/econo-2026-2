// The cards on the tree of a house. The tree is part of the room picture (features/group/village), so the places are in
// that picture's units: x is a card's middle, y its top.
export const HUNG_CARD = { w: 25, h: 33 }

// In the order they fill. More than these would be too small to tap, or hang behind the boxes.
export const TREE_PLACES: readonly { x: number; y: number; tilt: number }[] = [
  { x: 292, y: 160, tilt: -3 },
  { x: 270, y: 124, tilt: 5 },
  { x: 314, y: 124, tilt: -6 },
  { x: 250, y: 160, tilt: -5 },
  { x: 334, y: 160, tilt: 6 },
  { x: 292, y: 88, tilt: 3 },
  { x: 272, y: 196, tilt: 4 },
  { x: 314, y: 196, tilt: -4 },
]

// Which card hangs in each place, null where none does. A card already hanging stays where it is, and random ones of the
// others fill the rest, so a refresh does not move a card under a finger.
export function keepHung(hung: readonly (string | null)[], ids: readonly string[], random = Math.random): (string | null)[] {
  const kept = TREE_PLACES.map((_, i) => hung[i] ?? null).map((id) => (id !== null && ids.includes(id) ? id : null))
  const rest = ids.filter((id) => !kept.includes(id))
  return kept.map((id) => id ?? rest.splice(Math.floor(random() * rest.length), 1)[0] ?? null)
}

// By visit (the router's location key), so coming back from a card finds the same tree and a new visit draws again.
const byVisit = new Map<string, (string | null)[]>()

export function hungFor(visit: string, ids: readonly string[]): (string | null)[] {
  const hung = keepHung(byVisit.get(visit) ?? [], ids)
  byVisit.set(visit, hung)
  return hung
}
