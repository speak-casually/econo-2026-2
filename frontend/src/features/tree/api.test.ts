import { beforeEach, expect, test, vi } from 'vitest'
import { forgetScreens, keptScreens } from '../../lib/screenData'
import { supabase } from '../../lib/supabase'
import { createCard, deckCards, deleteCard, downloadCardImage, fetchCard, fetchHouseCards, houseCardsKey, keptCard, likeCard, loadMoreCards, report, unlikeCard, updateCard } from './api'
import { CardGoneError } from './card'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } } }))

const result = vi.fn()
const insert = vi.fn()
// Every builder step returns the same chain; awaiting it resolves to the next queued result.
const update = vi.fn()
const eq = vi.fn((_column: string, _value: unknown) => chain)
const or = vi.fn((_filter: string) => chain)
const chain: Record<string, unknown> = {
  insert,
  update,
  delete: () => chain,
  eq,
  order: () => chain,
  or,
  select: () => chain,
  limit: () => chain,
  single: () => chain,
  maybeSingle: () => chain,
  then: (f: (v: unknown) => unknown) => f(result()),
}
const upload = vi.fn()
const remove = vi.fn()
const download = vi.fn()

beforeEach(() => {
  vi.mocked(supabase.from).mockReturnValue(chain as never)
  insert.mockReturnValue(chain)
  update.mockReturnValue(chain)
  vi.mocked(supabase.storage.from).mockReturnValue({ upload, remove, download } as never)
  upload.mockResolvedValue({ error: null })
  remove.mockResolvedValue({ error: null })
  result.mockReset()
  upload.mockClear()
  remove.mockClear()
})

test('likeCard tells whether this press added the like', async () => {
  result.mockReturnValueOnce({ error: null })
  expect(await likeCard('c1')).toBe(true)
  result.mockReturnValueOnce({ error: { code: '23505', message: 'dup' } })
  expect(await likeCard('c1')).toBe(false)
})

test('unlikeCard tells whether a like row was deleted', async () => {
  result.mockReturnValueOnce({ data: [{ card_id: 'c1' }], error: null })
  expect(await unlikeCard('c1', 'u1')).toBe(true)
  result.mockReturnValueOnce({ data: [], error: null })
  expect(await unlikeCard('c1', 'u1')).toBe(false)
})

test('report sends the reason and names each known rejection', async () => {
  result.mockReturnValueOnce({ error: null })
  expect(await report('card', 'c1', 'spam')).toBe('ok')
  expect(insert).toHaveBeenLastCalledWith({ target_type: 'card', target_id: 'c1', reason: 'spam' })
  result.mockReturnValueOnce({ error: { code: '23505', message: 'dup' } })
  expect(await report('card', 'c1', 'spam')).toBe('already')
  result.mockReturnValueOnce({ error: { code: 'P0001', message: 'target_not_found' } })
  expect(await report('card', 'c1', 'spam')).toBe('missing')
  result.mockReturnValueOnce({ error: { code: 'P0001', message: 'rate_limited' } })
  expect(await report('card', 'c1', 'spam')).toBe('rate_limited')
  result.mockReturnValueOnce({ error: { code: '42501', message: 'denied' } })
  await expect(report('card', 'c1', 'spam')).rejects.toMatchObject({ code: '42501' })
})

const png = new Blob(['png'], { type: 'image/png' })
const letter = { template: 'tree', letter: ' 편지 ', stickers: [{ id: 'star' as const, x: 0.5, y: 0.1 }] }
const mine = { id: 'c1', userId: 'u1', drawingPath: 'u1/old.png' }
const at = { groupId: 'g1', houseId: 'u2' }
const unused = { data: [], error: null }
// The row a save answers with.
const saved = (over = {}) => ({
  data: { id: 'c1', user_id: 'u1', group_id: 'g1', house_id: 'u2', template: 'tree', drawing_path: null, stickers: [], letter: '새 편지', like_count: 3, comment_count: 0, hidden: false, created_at: '2026-12-29T00:00:00Z', profiles: { nickname: '루돌프', avatar_path: null }, ...over },
  error: null,
})

test('a new card uploads its drawing into my folder and stores that path with the stickers', async () => {
  result.mockReturnValueOnce(saved())
  expect(await createCard('u1', at, { ...letter, drawing: png })).toBe('c1')
  const [path, body, options] = upload.mock.calls[0]
  expect(path).toMatch(/^u1\/[0-9a-f-]{36}\.png$/)
  expect(body).toBe(png)
  expect(options).toEqual({ contentType: 'image/png', cacheControl: '31536000' })
  expect(insert).toHaveBeenLastCalledWith({ template: 'tree', letter: '편지', stickers: letter.stickers, drawing_path: path, group_id: 'g1', house_id: 'u2' })
  expect(remove).not.toHaveBeenCalled()
})

test('a WebP drawing goes up as .webp with its type', async () => {
  const webp = new Blob(['webp'], { type: 'image/webp' })
  result.mockReturnValueOnce(saved())
  await createCard('u1', at, { ...letter, drawing: webp })
  const [path, , options] = upload.mock.calls.at(-1)!
  expect(path).toMatch(/^u1\/[0-9a-f-]{36}\.webp$/)
  expect(options).toEqual({ contentType: 'image/webp', cacheControl: '31536000' })
})

test('a card the database refuses does not leave its drawing behind', async () => {
  result.mockReturnValueOnce({ data: null, error: { code: '23505', message: 'dup' } }).mockReturnValueOnce(unused)
  await expect(createCard('u1', at, { ...letter, drawing: png })).rejects.toMatchObject({ code: '23505' })
  expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]])
})

test('a drawing the bucket refuses stops the save before the card is written', async () => {
  upload.mockResolvedValueOnce({ error: { statusCode: '403', message: 'denied' } })
  await expect(createCard('u1', at, { ...letter, drawing: png })).rejects.toMatchObject({ statusCode: '403' })
  expect(insert).not.toHaveBeenCalled()
})

test('editing with a new drawing uploads it, writes the card, then deletes the old drawing', async () => {
  result.mockReturnValueOnce(saved()).mockReturnValueOnce(unused)
  await updateCard(mine, { ...letter, drawing: png })
  const path = upload.mock.calls[0][0]
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ drawing_path: path }))
  expect(remove).toHaveBeenCalledExactlyOnceWith(['u1/old.png'])
  expect(upload.mock.invocationCallOrder[0]).toBeLessThan(update.mock.invocationCallOrder[0])
  expect(update.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0])
})

test('editing back to the template clears the path and deletes the drawing; keeping it touches no file', async () => {
  result.mockReturnValueOnce(saved()).mockReturnValueOnce(unused)
  await updateCard(mine, { ...letter, drawing: null })
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ drawing_path: null }))
  expect(remove).toHaveBeenCalledExactlyOnceWith(['u1/old.png'])

  remove.mockClear()
  result.mockReturnValueOnce(saved())
  await updateCard(mine, { ...letter, drawing: 'u1/old.png' })
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ drawing_path: 'u1/old.png' }))
  expect(upload).not.toHaveBeenCalled()
  expect(remove).not.toHaveBeenCalled()
})

test('a refused edit keeps the old drawing and removes the new one; a drawing a card still uses is never removed', async () => {
  result.mockReturnValueOnce({ data: null, error: { code: '42501', message: 'denied' } }).mockReturnValueOnce(unused)
  await expect(updateCard(mine, { ...letter, drawing: png })).rejects.toMatchObject({ code: '42501' })
  expect(remove).toHaveBeenCalledExactlyOnceWith([upload.mock.calls[0][0]])

  remove.mockClear()
  result.mockReturnValueOnce(saved()).mockReturnValueOnce({ data: [{ id: 'c1' }], error: null })
  await updateCard(mine, { ...letter, drawing: null })
  expect(remove).not.toHaveBeenCalled()
})

test('deleting a card deletes its drawing', async () => {
  result.mockReturnValueOnce({ data: { id: 'c1', drawing_path: 'u1/old.png' }, error: null }).mockReturnValueOnce(unused)
  await deleteCard('c1')
  expect(remove).toHaveBeenCalledExactlyOnceWith(['u1/old.png'])
})

test('saving a card deleted in another tab says the card is gone and leaves no drawing behind', async () => {
  const gone = { data: null, error: { code: 'PGRST116', message: 'The result contains 0 rows' } }
  result.mockReturnValueOnce(gone).mockReturnValueOnce(unused)
  await expect(updateCard(mine, { ...letter, drawing: png })).rejects.toBeInstanceOf(CardGoneError)
  expect(remove).toHaveBeenCalledExactlyOnceWith([upload.mock.calls[0][0]])
})

test('a picture that will not download means the card is gone only when its row is gone too', async () => {
  const missing = { name: 'StorageApiError', message: 'Object not found' }
  download.mockResolvedValue({ data: null, error: missing })
  result.mockReturnValueOnce({ data: null, error: null })
  await expect(downloadCardImage({ id: 'c1', drawingPath: 'u1/old.png' })).rejects.toBeInstanceOf(CardGoneError)
  result.mockReturnValueOnce({ data: { id: 'c1' }, error: null })
  await expect(downloadCardImage({ id: 'c1', drawingPath: 'u1/old.png' })).rejects.toBe(missing)
})

test('a saved or deleted card changes the kept screens in place, and only the cards are asked for again', async () => {
  forgetScreens()
  keptScreens().set('house:u1', { data: 'house', at: 5 })
  keptScreens().set('cards:house:g1:u2', { data: { cards: [{ id: 'c9' }], total: 60, mine: null, next: null }, at: Date.now() })
  const house = () => keptScreens().get('cards:house:g1:u2')!.data as { total: number }
  const listed = () => (keptScreens().get('cards:house:g1:u2')!.data as { cards: { id: string; letter?: string }[] }).cards
  result.mockReturnValueOnce(saved())
  await createCard('u1', at, { ...letter, drawing: null })
  expect(listed().map((c) => c.id)).toEqual(['c1', 'c9'])
  expect(house()).toMatchObject({ total: 61, mine: { id: 'c1' } })
  expect(keptScreens().get('cards:house:g1:u2')!.at).toBe(0)
  expect(keptScreens().get('house:u1')).toEqual({ data: 'house', at: 5 })
  expect(keptCard('c1')).toMatchObject({ card: { letter: '새 편지' }, fresh: true })

  result.mockReturnValueOnce(saved({ letter: '고친 편지' }))
  await updateCard({ ...mine, drawingPath: null }, { ...letter, drawing: null })
  expect(listed()[0].letter).toBe('고친 편지')
  expect(house().total).toBe(61)
  expect(keptCard('c1')).toMatchObject({ card: { letter: '고친 편지' }, fresh: true })

  result.mockReturnValueOnce({ data: { id: 'c1', drawing_path: null }, error: null })
  await deleteCard('c1')
  expect(listed().map((c) => c.id)).toEqual(['c9'])
  expect(house()).toMatchObject({ total: 60, mine: null })
  expect(keptCard('c1')).toBeNull()

  // Someone else deleted this one.
  result.mockReturnValueOnce({ data: null, error: null })
  expect(await fetchCard('c9')).toBeNull()
  expect(listed()).toEqual([])
})

test('my like shows on the kept screens from the tap, is taken back when it fails, and is checked again', async () => {
  forgetScreens()
  const keep = (key: string, data: unknown, at = Date.now() - 1000) => keptScreens().set(key, { data, at })
  keep('cards:tree', { cards: [{ id: 'c1', likeCount: 3 }, { id: 'c2', likeCount: 8 }] })
  keep('likes:u1', { userId: 'u1', cardIds: ['c2'] })
  keep('me:u1', { card: { id: 'c1', likeCount: 3 } })
  keep('home:g1', 'group')
  const before = keptScreens()
  const likedIds = () => (keptScreens().get('likes:u1')?.data as { cardIds: string[] } | undefined)?.cardIds
  expect(keptCard('c1')?.fresh).toBe(true)

  result.mockReturnValueOnce({ error: null })
  const like = likeCard('c1')
  expect(keptCard('c1')).toMatchObject({ card: { likeCount: 4 }, fresh: true })
  expect(likedIds()).toEqual(['c2', 'c1'])
  // A list that loads while the like is on its way and already counts it.
  keep('cards:latest', { cards: [{ id: 'c1', likeCount: 4 }] }, Date.now())
  await like
  expect(keptScreens().get('cards:latest')).toEqual({ data: { cards: [{ id: 'c1', likeCount: 4 }] }, at: 0 })
  expect(keptCard('c1')).toMatchObject({ card: { likeCount: 4 }, fresh: true })
  expect(keptCard('c2')?.card.likeCount).toBe(8)
  expect(keptScreens().has('me:u1')).toBe(false)
  expect(keptScreens().get('home:g1')?.at).toBeGreaterThan(0)
  expect(keptScreens()).not.toBe(before)

  result.mockReturnValueOnce({ data: null, error: { code: '42501', message: 'service_not_open' } })
  await expect(unlikeCard('c1', 'u1')).rejects.toMatchObject({ code: '42501' })
  expect(keptCard('c1')?.card.likeCount).toBe(4)
  expect(likedIds()).toEqual(['c2', 'c1'])
  forgetScreens()
  expect(keptCard('c1')).toBeNull()
})

test('a like another tab already made keeps the heart, and the count is loaded again', async () => {
  forgetScreens()
  const at = Date.now() - 1000
  keptScreens().set('cards:tree', { data: { cards: [{ id: 'c1', likeCount: 3 }] }, at })
  keptScreens().set('likes:u1', { data: { userId: 'u1', cardIds: [] }, at })

  result.mockReturnValueOnce({ error: { code: '23505' } })
  expect(await likeCard('c1')).toBe(false)
  expect(keptScreens().get('likes:u1')).toEqual({ data: { userId: 'u1', cardIds: ['c1'] }, at })
  expect(keptCard('c1')).toMatchObject({ card: { likeCount: 3 }, fresh: false })

  result.mockReturnValueOnce({ data: [], error: null })
  expect(await unlikeCard('c1', 'u1')).toBe(false)
  expect(keptScreens().get('likes:u1')?.data).toEqual({ userId: 'u1', cardIds: [] })
  forgetScreens()
})

const row = (id: string) => ({ id, user_id: 'u', group_id: 'g1', house_id: 'u2', template: 'tree', drawing_path: null, stickers: [], letter: '', like_count: 0, comment_count: 0, hidden: false, created_at: `2026-12-20T00:00:00.${id.padStart(6, '0')}+00:00`, profiles: { nickname: '눈', avatar_path: null } })
// A page of a house's list, then (first page only) my newest card there.
const page = (ids: string[], count: number) => result.mockReturnValueOnce({ data: ids.map(row), count, error: null })
const noneOfMine = () => result.mockReturnValueOnce({ data: null, error: null })
const list = () => (keptScreens().get(houseCardsKey(at))!.data as { cards: { id: string }[] }).cards.map((c) => c.id)
async function openHouse(ids: string[], count: number) {
  page(ids, count)
  noneOfMine()
  const data = await fetchHouseCards(at, 'me')
  keptScreens().set(houseCardsKey(at), { data, at: Date.now() })
  return data
}

test('a house loads its cards a page at a time, each after the last card of the one before', async () => {
  forgetScreens()
  or.mockClear()
  expect(await openHouse(['9', '8'], 5)).toMatchObject({ total: 5, mine: null, next: { id: '8', at: '2026-12-20T00:00:00.000008+00:00' } })
  // One card came again: hung at the very same time as another.
  page(['8', '7', '6'], 4)
  await Promise.all([loadMoreCards(at), loadMoreCards(at)])
  expect(or.mock.calls).toEqual([['created_at.lt."2026-12-20T00:00:00.000008+00:00",and(created_at.eq."2026-12-20T00:00:00.000008+00:00",id.gt.8)']])
  expect(list()).toEqual(['9', '8', '7', '6'])
  page(['5'], 1)
  await loadMoreCards(at)
  expect(list()).toEqual(['9', '8', '7', '6', '5'])
  await loadMoreCards(at)
  expect(or).toHaveBeenCalledTimes(2)
})

test('a page that fails to load leaves the list as it was, and can be asked for again', async () => {
  forgetScreens()
  await openHouse(['9', '8'], 3)
  result.mockReturnValueOnce({ data: null, count: null, error: { code: '08006' } })
  await expect(loadMoreCards(at)).rejects.toMatchObject({ code: '08006' })
  expect(list()).toEqual(['9', '8'])
  page(['7'], 1)
  await loadMoreCards(at)
  expect(list()).toEqual(['9', '8', '7'])
})

test('loading a house again keeps the older pages, unless cards between them are missing', async () => {
  forgetScreens()
  await openHouse(['8', '7'], 4)
  page(['6', '5'], 2)
  await loadMoreCards(at)
  // A new card pushed 7 off the first page.
  expect((await openHouse(['9', '8'], 5)).next).toBeNull()
  expect(list()).toEqual(['9', '8', '7', '6', '5'])
  expect((await openHouse(['12', '11'], 8)).next).toMatchObject({ id: '11' })
  expect(list()).toEqual(['12', '11'])
})

test('the deck ‹ › walks is the cards of the house, kept so its next card opens without asking', async () => {
  forgetScreens()
  eq.mockClear()
  page(['a', 'b'], 3)
  noneOfMine()
  expect((await deckCards(at, 'me')).map((c) => c.id)).toEqual(['a', 'b'])
  expect(eq.mock.calls.slice(0, 3)).toEqual([['group_id', 'g1'], ['house_id', 'u2'], ['hidden', false]])
  await deckCards(at, 'me')
  await deckCards(at, 'me', ['a'])
  expect(result).toHaveBeenCalledTimes(2)
  expect(keptCard('b')?.card.id).toBe('b')
  // Past the last card walked, the next page joins.
  page(['c'], 1)
  expect((await deckCards(at, 'me', ['a', 'b'])).map((c) => c.id)).toEqual(['a', 'b', 'c'])
  expect((await deckCards(at, 'me', ['a', 'b', 'c'])).map((c) => c.id)).toEqual(['a', 'b', 'c'])
  expect(result).toHaveBeenCalledTimes(3)
  forgetScreens()
})
