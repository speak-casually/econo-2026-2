import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { EMPTY_TREE, ORNAMENT_MAX, ORNAMENTS, STARS, type TreeDecor } from './houseTree'
import { TreeDecorator } from './TreeDecorator'

const render = (initial: TreeDecor) => renderToStaticMarkup(<TreeDecorator groupId="g1" initial={initial} onSaved={() => {}} />)

const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)]
const paletteButtons = (html: string) => buttons(html).filter((m) => ORNAMENTS.some((o) => m[1].includes(o.label)))
const starButtons = (html: string) => buttons(html).filter((m) => STARS.some((s) => m[1].includes(s.label)))
const visibleText = (html: string) => html.replace(/<[^>]+>/g, ' ')

test('an open tree offers eight ornaments, three stars and 저장', () => {
  const html = render(EMPTY_TREE)
  expect(paletteButtons(html)).toHaveLength(8)
  expect(paletteButtons(html).every((m) => !m[0].includes('disabled=""'))).toBe(true)
  expect(starButtons(html)).toHaveLength(3)
  expect(buttons(html).some((m) => m[1] === '저장')).toBe(true)
})

test('a full tree shuts the palette and says why', () => {
  const full: TreeDecor = { star: null, ornaments: Array.from({ length: ORNAMENT_MAX }, () => ({ id: 'bell', x: 0.5, y: 0.5 })) }
  const html = render(full)
  expect(paletteButtons(html)).toHaveLength(8)
  expect(paletteButtons(html).every((m) => m[0].includes('disabled=""'))).toBe(true)
  expect(visibleText(html)).toContain('오너먼트는 30개까지 달 수 있어요')
})

test('each palette and star button carries the picture the tree draws for it', () => {
  const html = render(EMPTY_TREE)
  for (const o of ORNAMENTS) expect(paletteButtons(html).find((m) => m[1].includes(o.label))?.[1]).toContain(`data-ornament="${o.id}"`)
  for (const s of STARS) expect(starButtons(html).find((m) => m[1].includes(s.label))?.[1]).toContain(`data-star="${s.id}"`)
})

test('every control has a 44px hit area: palette, stars, 빼기 and the ornament handles', () => {
  const html = render({ star: null, ornaments: [{ id: 'bell', x: 0.5, y: 0.5 }, { id: 'candy', x: 0.52, y: 0.5 }] })
  for (const m of [...paletteButtons(html), ...starButtons(html)]) expect(m[0]).toContain('min-h-11')
  expect(buttons(html).find((m) => m[1] === '빼기')?.[0]).toContain('min-h-11')
  const handles = [...html.matchAll(/<div role="button"[^>]*>/g)].map((m) => m[0])
  expect(handles).toHaveLength(2)
  for (const h of handles) expect(h).toContain('size-11')
})
