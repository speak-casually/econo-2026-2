import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { DEFAULT_SIZE } from '../gift/boxShape'
import { GroupPlaza } from './GroupPlaza'
import type { BoxLook, Group, Member } from './home'
import { EMPTY_TREE, ORNAMENTS, STARS, type TreeDecor } from './houseTree'
import { HouseTree } from './HouseTree'

const member = (userId: string, nickname: string): Member => ({ userId, nickname, avatarPath: null })
const group = (members: Member[]): Group => ({ id: 'g1', name: '우리 동아리', inviteCode: 'ab12cd34', allManito: false, members })

const box = (i: number): BoxLook => ({
  id: `box-${i}`,
  boxColor: 'red',
  ribbonColor: 'gold',
  size: DEFAULT_SIZE,
  faces: {},
  stickers: [],
  spot: i % 2 ? { x: 0.5, y: 0.6 } : null,
  openedAt: null,
})

const plaza = (members: Member[], boxes: BoxLook[] = [], trees = new Map<string, TreeDecor>()) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <GroupPlaza group={group(members)} me="me" boxes={boxes} trees={trees} />
    </MemoryRouter>,
  )

const count = (html: string, needle: string) => html.split(needle).length - 1
const links = (html: string) => [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0])
const tree = (decor: TreeDecor) => renderToStaticMarkup(<HouseTree decor={decor} size={60} />)
const visibleText = (html: string) => html.replace(/<[^>]+>/g, ' ')

test('each member has a house link to their page, mine named 내 집', () => {
  const html = plaza([member('me', '루돌프'), member('f', '산타'), member('k', '눈사람')])
  const houses = links(html)
  expect(houses).toHaveLength(3)
  expect(houses.find((a) => a.includes('aria-label="내 집"'))).toContain('href="/groups/g1/members/me"')
  expect(houses.find((a) => a.includes('aria-label="산타님의 집"'))).toContain('href="/groups/g1/members/f"')
  expect(houses.find((a) => a.includes('aria-label="눈사람님의 집"'))).toContain('href="/groups/g1/members/k"')
})

test('alone, the plaza has only my house and no boxes', () => {
  const html = plaza([member('me', '루돌프')])
  expect(links(html)).toHaveLength(1)
  expect(html).toContain('aria-label="내 집"')
  expect(count(html, 'data-testid="plaza-box"')).toBe(0)
  expect(count(html, 'data-testid="plaza-mound"')).toBe(0)
})

test('45 boxes stand 40 in 3D and fold the rest into one mound, with no count shown', () => {
  const html = plaza([member('me', '루돌프'), member('f', '산타')], Array.from({ length: 45 }, (_, i) => box(i)))
  expect(count(html, 'data-testid="plaza-box"')).toBe(40)
  expect(count(html, 'data-testid="plaza-mound"')).toBe(1)
  expect(visibleText(html)).not.toMatch(/\d/)
})

test('the boxes are one picture with one label', () => {
  const html = plaza([member('me', '루돌프')], [box(1), box(2)])
  expect(count(html, 'role="img"')).toBe(1)
  expect(html).toContain('role="img" aria-label="트리 아래 쌓인 선물 상자들"')
})

test('a tree skips ornaments it does not know', () => {
  const known = { star: null, ornaments: [{ id: 'bell', x: 0.5, y: 0.5 }] }
  expect(tree(known)).not.toBe(tree(EMPTY_TREE))
  expect(tree({ star: 'star-nope', ornaments: [{ id: 'nope', x: 0.5, y: 0.5 }] })).toBe(tree(EMPTY_TREE))
})

test('every ornament and star in the catalog has a drawing', () => {
  const bare = tree(EMPTY_TREE)
  for (const { id } of ORNAMENTS) expect(tree({ star: null, ornaments: [{ id, x: 0.5, y: 0.5 }] })).not.toBe(bare)
  for (const { id } of STARS) expect(tree({ star: id, ornaments: [] })).not.toBe(bare)
})

test('a tree with ids that name inherited object keys draws without them instead of crashing', () => {
  const decor = { star: '__proto__', ornaments: ['__proto__', 'constructor', 'toString'].map((id) => ({ id, x: 0.5, y: 0.5 })) }
  const html = renderToStaticMarkup(<HouseTree decor={decor} size={100} />)
  expect(html).toContain('fill-tree')
  expect(html).not.toContain('translate(')
})
