import { describe, expect, test } from 'vitest'
import {
  clampSheetY,
  cycleSheetSnap,
  settleSheetSnap,
  sheetTranslateY,
  type VillageSheetHeights,
} from './sheet'

const HEIGHTS: VillageSheetHeights = { collapsed: 68, peek: 220, expanded: 400 }

describe('sheetTranslateY', () => {
  test('maps each snap to its downward translate offset from expanded height', () => {
    expect(sheetTranslateY('expanded', HEIGHTS)).toBe(0)
    expect(sheetTranslateY('peek', HEIGHTS)).toBe(180)
    expect(sheetTranslateY('collapsed', HEIGHTS)).toBe(332)
  })

  test('never returns a negative offset when expanded is smaller than a target', () => {
    expect(sheetTranslateY('peek', { collapsed: 68, peek: 200, expanded: 160 })).toBe(0)
  })
})

describe('clampSheetY', () => {
  test('clamps y within [0, expanded - collapsed]', () => {
    expect(clampSheetY(-40, HEIGHTS)).toBe(0)
    expect(clampSheetY(0, HEIGHTS)).toBe(0)
    expect(clampSheetY(180, HEIGHTS)).toBe(180)
    expect(clampSheetY(500, HEIGHTS)).toBe(332)
  })

  test('clamps to 0 when expanded is not taller than collapsed', () => {
    expect(clampSheetY(50, { collapsed: 68, peek: 68, expanded: 68 })).toBe(0)
    expect(clampSheetY(50, { collapsed: 80, peek: 80, expanded: 60 })).toBe(0)
  })
})

describe('settleSheetSnap', () => {
  test('short flick down steps one snap down, while a full drag past peek settles to collapsed', () => {
    expect(settleSheetSnap(10, 0.35, 'expanded', HEIGHTS)).toBe('peek')
    expect(settleSheetSnap(180, 0.8, 'peek', HEIGHTS)).toBe('collapsed')
    expect(settleSheetSnap(332, 0.6, 'collapsed', HEIGHTS)).toBe('collapsed')
    expect(settleSheetSnap(300, 0.8, 'expanded', HEIGHTS)).toBe('collapsed')
  })

  test('short flick up steps one snap up, while a full drag past peek settles to expanded', () => {
    expect(settleSheetSnap(320, -0.35, 'collapsed', HEIGHTS)).toBe('peek')
    expect(settleSheetSnap(180, -0.9, 'peek', HEIGHTS)).toBe('expanded')
    expect(settleSheetSnap(0, -0.5, 'expanded', HEIGHTS)).toBe('expanded')
    expect(settleSheetSnap(20, -0.9, 'collapsed', HEIGHTS)).toBe('expanded')
  })

  test('below flick threshold settles to the nearest snap by translateY', () => {
    expect(settleSheetSnap(40, 0.34, 'expanded', HEIGHTS)).toBe('expanded')
    expect(settleSheetSnap(120, -0.34, 'expanded', HEIGHTS)).toBe('peek')
    expect(settleSheetSnap(240, 0, 'peek', HEIGHTS)).toBe('peek')
    expect(settleSheetSnap(280, 0.1, 'peek', HEIGHTS)).toBe('collapsed')
    expect(settleSheetSnap(-20, 0, 'peek', HEIGHTS)).toBe('expanded')
    expect(settleSheetSnap(450, 0, 'peek', HEIGHTS)).toBe('collapsed')
  })
})

describe('cycleSheetSnap', () => {
  test('toggles collapsed <-> peek and folds expanded to peek', () => {
    expect(cycleSheetSnap('collapsed')).toBe('peek')
    expect(cycleSheetSnap('peek')).toBe('collapsed')
    expect(cycleSheetSnap('expanded')).toBe('peek')
  })
})
