import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { fetchSentGifts, type SentGift } from './api'
import { SentGifts } from './SentGifts'

const gift = (over: Partial<SentGift>): SentGift => ({
  id: 'b1',
  kind: 'designated',
  groupName: '우리 동아리',
  openAt: new Date('2027-01-10T20:00:00+09:00'),
  recipient: { nickname: '산타', avatarPath: null },
  boxColor: 'red',
  ribbonColor: 'gold',
  stickers: [],
  face: null,
  reply: null,
  drawn: true,
  ...over,
})

const html = (gifts: SentGift[] | null) => renderToStaticMarkup(<SentGifts gifts={gifts} />)

test('a reply shows with who wrote it, and gifts without one are folded away', () => {
  const [open, folded] = html([
    gift({ id: 'b1', recipient: { nickname: '눈사람', avatarPath: null } }),
    gift({ id: 'b2', reply: '고마워요!' }),
  ]).split('<details')
  expect(open).toContain('산타님에게')
  expect(open).toContain('고마워요!')
  expect(open).not.toContain('눈사람')
  expect(folded).toContain('답장이 없는 선물 1개')
  expect(folded).toContain('눈사람님에게')
})

test('a manito gift that reached no one says so', () =>
  expect(html([gift({ kind: 'manito', recipient: null })])).toContain('받을 친구가 없어 전달되지 않았어요'))

test('a manito gift not drawn yet is not called undelivered', () => {
  const markup = html([gift({ kind: 'manito', recipient: null, drawn: false })])
  expect(markup).toContain('그룹에 들어가면 받을 친구가 정해져요')
  expect(markup).not.toContain('전달되지 않았어요')
})

test('nothing shows when I sent nothing, and a failed load is not shown as no gifts', () => {
  expect(html([])).toBe('')
  expect(html(null)).toContain('불러오지 못했어요')
})

test('fetchSentGifts matches each reply to the box it answers', async () => {
  const box = { kind: 'manito', box_color: 'red', ribbon_color: 'gold', stickers: [], faces: {}, groups: { name: 'g' }, gift_rounds: { open_at: '2027-01-10T11:00:00Z', draws: [] }, profiles: null }
  const rows: Record<string, unknown[]> = {
    gift_box_contents: [{ box_id: 'a', gift_boxes: box }, { box_id: 'b', gift_boxes: box }],
    // 'z' answers a box I received: I wrote it, so it must not show up.
    gift_replies: [{ box_id: 'z', message: '내가 쓴 답장' }, { box_id: 'b', message: '고마워요' }],
  }
  vi.spyOn(supabase, 'from').mockImplementation(((table: string) => {
    const chain = { select: () => chain, eq: () => chain, lte: () => chain, order: () => chain, then: (f: (v: unknown) => unknown) => f({ data: rows[table], error: null }) }
    return chain
  }) as never)
  expect((await fetchSentGifts('me')).map((g) => [g.id, g.reply])).toEqual([['a', null], ['b', '고마워요']])
})
