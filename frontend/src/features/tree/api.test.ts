import { beforeEach, expect, test, vi } from 'vitest'
import { supabase } from '../../lib/supabase'
import { createCard, deleteCard, downloadCardImage, likeCard, report, unlikeCard, updateCard } from './api'
import { CardGoneError } from './card'

vi.mock('../../lib/supabase', () => ({ supabase: { from: vi.fn(), storage: { from: vi.fn() } } }))

const result = vi.fn()
const insert = vi.fn()
// Every builder step returns the same chain; awaiting it resolves to the next queued result.
const update = vi.fn()
const chain = {
  insert,
  update,
  delete: () => chain,
  eq: () => chain,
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
const unused = { data: [], error: null }

test('a new card uploads its drawing into my folder and stores that path with the stickers', async () => {
  result.mockReturnValueOnce({ data: { id: 'c1' }, error: null })
  expect(await createCard('u1', { ...letter, drawing: png })).toBe('c1')
  const [path, body, options] = upload.mock.calls[0]
  expect(path).toMatch(/^u1\/[0-9a-f-]{36}\.png$/)
  expect(body).toBe(png)
  expect(options).toEqual({ contentType: 'image/png' })
  expect(insert).toHaveBeenLastCalledWith({ template: 'tree', letter: '편지', stickers: letter.stickers, drawing_path: path })
  expect(remove).not.toHaveBeenCalled()
})

test('a card the database refuses does not leave its drawing behind', async () => {
  result.mockReturnValueOnce({ data: null, error: { code: '23505', message: 'dup' } }).mockReturnValueOnce(unused)
  await expect(createCard('u1', { ...letter, drawing: png })).rejects.toMatchObject({ code: '23505' })
  expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]])
})

test('a drawing the bucket refuses stops the save before the card is written', async () => {
  upload.mockResolvedValueOnce({ error: { statusCode: '403', message: 'denied' } })
  await expect(createCard('u1', { ...letter, drawing: png })).rejects.toMatchObject({ statusCode: '403' })
  expect(insert).not.toHaveBeenCalled()
})

test('editing with a new drawing uploads it, writes the card, then deletes the old drawing', async () => {
  result.mockReturnValueOnce({ data: { id: 'c1' }, error: null }).mockReturnValueOnce(unused)
  await updateCard(mine, { ...letter, drawing: png })
  const path = upload.mock.calls[0][0]
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ drawing_path: path }))
  expect(remove).toHaveBeenCalledExactlyOnceWith(['u1/old.png'])
  expect(upload.mock.invocationCallOrder[0]).toBeLessThan(update.mock.invocationCallOrder[0])
  expect(update.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0])
})

test('editing back to the template clears the path and deletes the drawing; keeping it touches no file', async () => {
  result.mockReturnValueOnce({ data: { id: 'c1' }, error: null }).mockReturnValueOnce(unused)
  await updateCard(mine, { ...letter, drawing: null })
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ drawing_path: null }))
  expect(remove).toHaveBeenCalledExactlyOnceWith(['u1/old.png'])

  remove.mockClear()
  result.mockReturnValueOnce({ data: { id: 'c1' }, error: null })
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
  result.mockReturnValueOnce({ data: { id: 'c1' }, error: null }).mockReturnValueOnce({ data: [{ id: 'c1' }], error: null })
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
