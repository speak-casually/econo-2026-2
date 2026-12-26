import { expect, it } from 'vitest'
import * as guide from '../features/guide/art'
import * as guideSeollal from '../features/guide/seollal'
import { CARD_STICKERS } from '../features/tree/stickers'
import * as art from './art'
import * as seollal from './seollal'

// The Toss build puts the Seollal modules in place of these, so the callers must find the same names there.
it('has every name of the art it replaces', () => {
  for (const name of Object.keys(art).filter((n) => n !== 'brushStroke')) expect(typeof seollal[name as keyof typeof seollal], name).toBe(typeof art[name as keyof typeof art])
  expect(Object.keys(guideSeollal).sort()).toEqual(Object.keys(guide).sort())
})

it('draws every template and sticker', () => {
  for (const id of ['snowflake', 'sled', 'house', 'snowman', 'tree', 'cookie']) expect(seollal.motifArt(id, '#c8322b')).not.toBe('')
  for (const { id } of CARD_STICKERS) expect(seollal.sticker(id)).not.toBe(seollal.sticker('none'))
})

it('keeps the parts other code reaches into', () => {
  expect(seollal.gift('#c8322b', '#f2b632')).toContain('class="lid"')
  expect(seollal.house(1, '#4d5566')).toContain('<rect x="20" y="44" width="60" height="38" fill="')
  expect(seollal.gift('"><script>', '#fff', 64, 1, '"><script>')).not.toContain('<script>')
})
