import { describe, expect, it } from 'vitest'
import { addOrnament, EMPTY_TREE, ORNAMENT_MAX, parseTree, treeFailure } from './houseTree'

describe('parseTree', () => {
  it('null gives the empty tree', () => expect(parseTree(null)).toEqual(EMPTY_TREE))
  it('drops malformed ornaments, clamps, keeps unknown ids', () => {
    const t = parseTree({ star: 'star-gold', ornaments: [{ id: 1 }, { id: 'a', x: '0' }, { id: 'zzz', x: 1.4, y: -2 }] })
    expect(t).toEqual({ star: 'star-gold', ornaments: [{ id: 'zzz', x: 1, y: 0 }] })
  })
  it('caps at 30', () => {
    const ornaments = Array.from({ length: 35 }, () => ({ id: 'bell', x: 0.5, y: 0.5 }))
    expect(parseTree({ star: null, ornaments }).ornaments).toHaveLength(ORNAMENT_MAX)
  })
})

describe('addOrnament', () => {
  it('is a no-op at the cap', () => {
    const full = parseTree({ ornaments: Array.from({ length: 30 }, () => ({ id: 'bell', x: 0, y: 0 })) })
    expect(addOrnament(full, 'candy', { x: 1, y: 1 })).toBe(full)
  })
})

describe('treeFailure', () => {
  it('maps raised messages', () => expect(treeFailure({ code: 'P0001', message: 'tree_locked' })).toBe('tree_locked'))
  it('falls back to failed', () => {
    expect(treeFailure({ code: 'P0001', message: 'nope' })).toBe('failed')
    expect(treeFailure({ code: 'P0001', message: 'toString' })).toBe('failed')
  })
})
