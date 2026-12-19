import { expect, test } from 'vitest'
import { GROUP_MEMBER_MAX } from './group'
import { layout, ROOM, roomSpots, settle, villageMap, type Villager } from './village'

const villager = (over: Partial<Villager> = {}): Villager => ({
  nickname: '산타',
  isMe: false,
  sentByMe: false,
  href: '/groups/g/members/u',
  boxes: [],
  ...over,
})

test('every group size up to the member limit gets a plot per house plus a lot, none overlapping', () => {
  for (let n = 2; n <= GROUP_MEMBER_MAX; n++) {
    const { houses, lot, free } = layout(n)
    expect(houses).toHaveLength(n)
    const plots = [...houses, lot, ...free]
    // One expect per group size: one per pair is about 258,000 calls, slow enough to time out on CI.
    const overlaps = plots.flatMap((a, i) =>
      plots.slice(i + 1).filter((b) => a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]).map((b) => [a, b]),
    )
    expect(overlaps, `n=${n}`).toEqual([])
  }
})

test('a house keeps its place around the plaza when the next one is built, on the spot the lot marked', () => {
  const from = (n: number) => {
    const { houses, lot, cx, cy } = layout(n)
    return [...houses, lot].map((p) => [Math.round(p.x - cx), Math.round(p.y - cy)])
  }
  for (let n = 2; n < GROUP_MEMBER_MAX; n++) expect(from(n + 1).slice(0, n + 1), `n=${n}`).toEqual(from(n))
})

const people = (n: number, me = 4) => Array.from({ length: n }, (_, i) => villager({ href: `/groups/g/members/${(i * 7919 + 13) % 9973}`, isMe: i === me }))

test('every member sees the same village, whatever order the members come in', () => {
  const homes = (ms: Villager[]) => settle(ms).map((m) => m.href)
  const mine = homes(people(20, 0))
  expect(new Set(mine).size).toBe(20)
  for (let me = 1; me < 20; me++) expect(homes(people(20, me))).toEqual(mine)
  expect(homes(people(20).reverse())).toEqual(mine)
})

test('a newcomer makes only a few houses move', () => {
  let moved = 0
  for (let n = 5; n < 30; n++) {
    const before = settle(people(n)), after = settle(people(n + 1))
    moved += before.filter((m, i) => after[i].href !== m.href).length
  }
  expect(moved / 25).toBeLessThan(4)
})

test('a house shows at most two box drawings however many it holds', () => {
  const box = { box: '#abcdef', ribbon: '#fedcba' }
  const { svg } = villageMap([villager({ boxes: [box, box, box, box, box] }), villager()], true)
  expect(svg.split('fill="#abcdef"').length - 1).toBe(2 * 2)
})

test('the empty lot is drawn only while people can be invited', () => {
  const ms = [villager(), villager({ isMe: true })]
  expect(villageMap(ms, true).svg).toContain('초대하기')
  expect(villageMap(ms, false).svg).not.toContain('초대하기')
})

test('my house is tagged 내 집, a long nickname is cut, and user text is escaped', () => {
  const { svg } = villageMap([villager({ isMe: true, nickname: '루돌프' }), villager({ nickname: '<b>일이삼사오육칠' })], false)
  expect(svg).toContain('>내 집</text>')
  expect(svg).toContain('>&lt;b&gt;일이…</text>')
  expect(svg).not.toContain('<b>')
})

test('boxes stay inside the room, however many one house gets in a full group', () => {
  // Everyone else's designated box and one manito box.
  for (let n = 1; n <= GROUP_MEMBER_MAX; n++) {
    const spots = roomSpots(n)
    expect(spots.map((s) => s.k).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, k) => k))
    for (const { x, y, size } of spots) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + size).toBeLessThanOrEqual(ROOM.w)
      expect(y, `n=${n}`).toBeGreaterThanOrEqual(80)
      expect(y + size).toBeLessThanOrEqual(ROOM.h)
    }
  }
})

test('the front row of a room is drawn last, so it lies on top of the rows behind it', () => {
  const ys = roomSpots(9).map((s) => s.y)
  expect(ys).toEqual([...ys].sort((a, b) => a - b))
  expect(roomSpots(9).at(-1)!.k).toBeLessThan(4)
})

test('a nickname with a quote and a tag stays inside the house label', () => {
  const { svg } = villageMap([villager({ nickname: '"><i id=x>' }), villager()], false)
  expect(svg).toContain('aria-label="&quot;&gt;&lt;i id=x&gt;의 집"')
  expect(svg).not.toContain('<i id=x>')
})
