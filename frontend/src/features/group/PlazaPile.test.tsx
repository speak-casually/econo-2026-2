import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SIZE } from '../gift/boxShape'
import { PlazaPile } from './PlazaPile'

const art = (boxColor: string) => ({ boxColor, ribbonColor: 'gold', stickers: [], size: DEFAULT_SIZE, faces: {} })
const at = { x: 0.5, y: 0.6 }
const noop = () => {}
// Each box's position as it appears in the markup, in drawing order: [left, top].
const places = (html: string) =>
  [...html.matchAll(/left:([\d.]+)%;top:calc\(([^)]*)\)/g)].map((m) => [Number(m[1]).toFixed(2), m[2]])

describe('PlazaPile in step 6', () => {
  it('hides the other boxes from screen readers so they cannot be read or counted', () => {
    const others = ['a', 'b'].map((id) => ({ id, ...art('green'), spot: null }))
    const html = renderToStaticMarkup(<PlazaPile boxes={others} mine={{ art: art('red'), spot: null, onMove: noop }} />)
    const boxes = [...html.matchAll(/<div[^>]*data-testid="plaza-box"[^>]*>/g)].map((m) => m[0])
    expect(boxes).toHaveLength(2)
    for (const b of boxes) expect(b).toContain('aria-hidden="true"')
  })

  it('previews a box with no spot where the plaza will put it', () => {
    const others = ['a', 'b', 'c'].map((id) => ({ id, ...art('green'), spot: null }))
    const plaza = renderToStaticMarkup(<PlazaPile boxes={[...others, { id: 'm', ...art('red'), spot: null }]} label="x" />)
    const step6 = renderToStaticMarkup(<PlazaPile boxes={others} mine={{ art: art('red'), spot: null, onMove: noop }} />)
    expect(places(step6)[3]).toEqual(places(plaza)[3])
  })

  it('keeps an edited box at its own height in the pile, under boxes placed after it', () => {
    const mine = { id: 'm', ...art('red'), spot: at }
    const later = { id: 'later', ...art('green'), spot: at }
    const plaza = renderToStaticMarkup(<PlazaPile boxes={[mine, later]} label="x" />)
    const step6 = renderToStaticMarkup(
      <PlazaPile boxes={[mine, later]} mine={{ id: 'm', art: art('red'), spot: at, onMove: noop }} />,
    )
    expect(places(step6)).toHaveLength(2)
    expect(places(step6).map((p) => p[1]).sort()).toEqual(places(plaza).map((p) => p[1]).sort())
    // The later box still stands on top of mine, as in the plaza.
    expect(places(step6)[0]).toEqual(places(plaza)[1])
  })
})

// Every z-index in drawing order: the tree first, then the boxes, then the box being placed.
const zs = (html: string) => [...html.matchAll(/z-index:(\d+)/g)].map((m) => Number(m[1]))

describe('PlazaPile depth', () => {
  it('keeps boxes stacked behind the tree under it, and boxes in front over it', () => {
    const back = { x: 0.5, y: 0.2 }
    const front = { x: 0.5, y: 0.6 }
    const boxes = [back, back, back, front, front].map((spot, i) => ({ id: `${i}`, ...art('green'), spot }))
    const [tree, ...rest] = zs(renderToStaticMarkup(<PlazaPile boxes={boxes} label="x" />))
    expect(rest).toHaveLength(5)
    for (const z of rest.slice(0, 3)) expect(z).toBeLessThan(tree)
    for (const z of rest.slice(3)) expect(z).toBeGreaterThan(tree)
  })

  it('draws the box being placed behind the tree when it stands behind it, but never right under it', () => {
    const html = renderToStaticMarkup(
      <PlazaPile boxes={[]} mine={{ art: art('red'), spot: { x: 0.5, y: 0.2 }, onMove: noop }} />,
    )
    const [tree, mine] = zs(html)
    expect(mine).toBeLessThan(tree)
    const [[left]] = places(html)
    expect(Math.abs(Number(left) / 100 - 0.5)).toBeGreaterThan(0.25)
  })
})
