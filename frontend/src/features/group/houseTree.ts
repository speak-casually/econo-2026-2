import { errorCode, raisedMessage } from '../../lib/errors'
import { PENDING_TABLE_MISSING, pendingFrom, pendingRpc } from '../../lib/pending'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'

export type Ornament = { id: string; x: number; y: number }
export type TreeDecor = { star: string | null; ornaments: Ornament[] }

export const EMPTY_TREE: TreeDecor = { star: null, ornaments: [] }

// ids are stored in group_trees: never rename one.
export const ORNAMENTS: readonly { id: string; label: string }[] = [
  { id: 'ball-red', label: '빨간 공' },
  { id: 'ball-gold', label: '금색 공' },
  { id: 'ball-blue', label: '파란 공' },
  { id: 'bell', label: '종' },
  { id: 'candy', label: '사탕' },
  { id: 'snowflake', label: '눈송이' },
  { id: 'gingerbread', label: '쿠키' },
  { id: 'light', label: '전구' },
]

// ids are stored in group_trees: never rename one.
export const STARS: readonly { id: string; label: string }[] = [
  { id: 'star-gold', label: '금색 별' },
  { id: 'star-silver', label: '은색 별' },
  { id: 'star-red', label: '빨간 별' },
]

export const ORNAMENT_MAX = 30

// The tree in the middle of every plaza: a gold star and a string of lights, the same for every group.
const TREE_SPOTS: readonly { x: number; y: number }[] = [
  [0.42, 0.3], [0.58, 0.36], [0.34, 0.5], [0.5, 0.55], [0.66, 0.5],
  [0.26, 0.72], [0.42, 0.78], [0.58, 0.8], [0.74, 0.74],
].map(([x, y]) => ({ x, y }))

export const BIG_TREE: TreeDecor = {
  star: 'star-gold',
  ornaments: TREE_SPOTS.map((at) => ({ id: 'light', ...at })),
}

// A new ornament lands on the next free-looking spot so several added in a row do not hide each other.
export const nextOrnamentSpot = (t: TreeDecor): { x: number; y: number } => TREE_SPOTS[t.ornaments.length % TREE_SPOTS.length]

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

const parseOrnament = (v: unknown): Ornament | null => {
  if (typeof v !== 'object' || v === null) return null
  const { id, x, y } = v as Record<string, unknown>
  if (typeof id !== 'string' || typeof x !== 'number' || typeof y !== 'number') return null
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { id, x: clamp01(x), y: clamp01(y) }
}

// Unknown ids pass: drawing skips what it cannot name.
export function parseTree(json: unknown): TreeDecor {
  if (typeof json !== 'object' || json === null) return EMPTY_TREE
  const { star, ornaments } = json as Record<string, unknown>
  const list = Array.isArray(ornaments) ? ornaments : []
  return {
    star: typeof star === 'string' ? star : null,
    ornaments: list.map(parseOrnament).filter((o): o is Ornament => o !== null).slice(0, ORNAMENT_MAX),
  }
}

const place = (at: { x: number; y: number }) => ({ x: clamp01(at.x), y: clamp01(at.y) })

export const addOrnament = (t: TreeDecor, id: string, at: { x: number; y: number }): TreeDecor =>
  t.ornaments.length >= ORNAMENT_MAX ? t : { ...t, ornaments: [...t.ornaments, { id, ...place(at) }] }

export const moveOrnament = (t: TreeDecor, index: number, at: { x: number; y: number }): TreeDecor => ({
  ...t,
  ornaments: t.ornaments.map((o, i) => (i === index ? { ...o, ...place(at) } : o)),
})

export const removeOrnament = (t: TreeDecor, index: number): TreeDecor => ({
  ...t,
  ornaments: t.ornaments.filter((_, i) => i !== index),
})

export const setStar = (t: TreeDecor, id: string | null): TreeDecor => ({ ...t, star: id })

export async function fetchGroupTrees(groupId: string): Promise<Map<string, TreeDecor>> {
  const { data, error } = await pendingFrom('group_trees').select('user_id, star, ornaments').eq('group_id', groupId)
  if (error) {
    if (errorCode(error) === PENDING_TABLE_MISSING) return new Map()
    throw error
  }
  return new Map((data ?? []).map((r) => [r.user_id, parseTree(r)]))
}

export async function saveGroupTree(groupId: string, t: TreeDecor): Promise<void> {
  const { error } = await pendingRpc('save_group_tree', { p_group_id: groupId, p_tree: t })
  if (error) throw error
}

export type TreeFailure = 'tree_locked' | 'not_member' | 'invalid_tree' | 'rate_limited' | 'failed'

export const TREE_FAILURE_MESSAGE: Record<TreeFailure, string> = {
  tree_locked: '개봉 시각이 지나 트리를 더 꾸밀 수 없어요',
  not_member: '이 그룹의 멤버가 아니에요',
  invalid_tree: '트리를 다시 꾸며 주세요',
  rate_limited: '잠시 후 다시 시도해 주세요',
  failed: SAVE_FAILURE_MESSAGE.failed,
}

export function treeFailure(e: unknown): TreeFailure {
  const code = raisedMessage(e)
  return code && Object.hasOwn(TREE_FAILURE_MESSAGE, code) && code !== 'failed' ? (code as TreeFailure) : 'failed'
}
