// A sticker's turn: clockwise, in whole degrees 0-359.
export const normalTurn = (deg: number): number => ((Math.round(deg) % 360) + 360) % 360

// [ and ] turn a focused sticker by this much.
export const TURN_KEYS: Record<string, number> = { '[': -15, ']': 15 }
