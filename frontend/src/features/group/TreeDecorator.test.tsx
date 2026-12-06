import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { EMPTY_TREE, ORNAMENT_MAX, ORNAMENTS, STARS, type TreeDecor } from './houseTree'
import { TreeDecorator } from './TreeDecorator'

const render = (initial: TreeDecor, locked = false) =>
  renderToStaticMarkup(<TreeDecorator groupId="g1" initial={initial} locked={locked} onSaved={() => {}} />)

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

test('a locked tree is only shown, with no save button', () => {
  const html = render({ star: 'star-gold', ornaments: [{ id: 'bell', x: 0.5, y: 0.5 }] }, true)
  expect(visibleText(html)).toContain('개봉 시각이 지나 트리를 더 꾸밀 수 없어요')
  expect(buttons(html).some((m) => m[1] === '저장')).toBe(false)
  expect(paletteButtons(html)).toHaveLength(0)
  expect(html).not.toContain('role="button"')
})
