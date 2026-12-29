import type { Tables } from '../../lib/database.types'
import { errorCode, isUniqueViolation, raisedMessage } from '../../lib/errors'
import { correctScreens, isFresh, keptScreens, type Kept } from '../../lib/screenData'
import { PICTURE_CACHE_SECONDS } from '../../lib/image'
import { supabase } from '../../lib/supabase'
import { CardGoneError, todaysCard, type MyLatest, type StoredTemplate } from './card'
import { parseStickers, type CardSticker } from './stickers'

export type TreeCard = {
  id: string
  userId: string
  groupId: string
  // Whose house it hangs in.
  houseId: string
  template: StoredTemplate
  drawingPath: string | null
  stickers: CardSticker[]
  letter: string
  likeCount: number
  commentCount: number
  hidden: boolean
  createdAt: Date
  author: { nickname: string; avatarPath: string | null }
}

// Where a card hangs: a member's house in one group. Both are fixed once it hangs.
export type CardPlace = Pick<TreeCard, 'groupId' | 'houseId'>

// drawing: a Blob is a new picture to upload, a string is the stored path to keep, null is no picture (the template shows).
export type CardInput = { template: StoredTemplate; letter: string; stickers: CardSticker[]; drawing: Blob | string | null }

const CARD_SELECT = '*, profiles!tree_cards_user_id_fkey(nickname, avatar_path)'

type CardRow = Tables<'tree_cards'> & { profiles: { nickname: string; avatar_path: string | null } }

const toTreeCard = (row: CardRow): TreeCard => ({
  id: row.id,
  userId: row.user_id,
  groupId: row.group_id,
  houseId: row.house_id,
  template: row.template,
  drawingPath: row.drawing_path,
  stickers: parseStickers(row.stickers),
  letter: row.letter,
  likeCount: row.like_count,
  commentCount: row.comment_count,
  hidden: row.hidden,
  createdAt: new Date(row.created_at),
  author: { nickname: row.profiles.nickname, avatarPath: row.profiles.avatar_path },
})

// A card opened from a house is not loaded again within this time.
export const CARDS_FRESH_MS = 60_000

// Screens that show cards keep them under `cards:…`, as { cards }.
type KeptCards = { cards: TreeCard[] }
// A house gets new cards every day, so its list comes a page at a time, newest first.
export const CARDS_PAGE = 40
// total counts the cards not loaded yet too. mine is my newest card there, even one an admin hid, which no list has.
// next is the last card loaded, as the server wrote its time (a Date drops the microseconds); null when that was all.
export type HouseCards = KeptCards & { total: number; mine: MyLatest; next: { at: string; id: string } | null }

export const houseCardsKey = ({ groupId, houseId }: CardPlace) => `cards:house:${groupId}:${houseId}`

// A card some screen already showed, so opening it need not wait. The newest copy wins.
export function keptCard(id: string, screens = keptScreens()): { card: TreeCard; fresh: boolean } | null {
  const copies = [...screens]
    .filter(([key]) => key.startsWith('cards:'))
    .flatMap(([, entry]) => {
      const card = (entry.data as KeptCards).cards.find((c) => c.id === id)
      return card ? [{ card, entry }] : []
    })
    .sort((a, b) => b.entry.at - a.entry.at)
  return copies.length > 0 ? { card: copies[0].card, fresh: isFresh(copies[0].entry, CARDS_FRESH_MS) } : null
}

// The cards I liked, kept under `likes:…`.
export type KeptLikes = { userId: string; cardIds: string[] }

// My like shows on the kept screens from the tap on, rather than lose every kept card. Returns what to call with the
// result: 'failed' takes it back, and 'already' (done in another tab) takes back only the count, which did not know of
// it and is loaded again. What loaded meanwhile may count the like or not, so it is loaded again too.
function keepLike(cardId: string, liked: boolean): (result: 'changed' | 'already' | 'failed') => void {
  const tappedAt = Date.now()
  const setLike = (key: string, entry: Kept, on: boolean): Kept | undefined => {
    if (key.startsWith('me:')) return undefined
    if (key.startsWith('likes:')) {
      const likes = entry.data as KeptLikes
      const others = likes.cardIds.filter((id) => id !== cardId)
      return { ...entry, data: { ...likes, cardIds: on ? [...others, cardId] : others } }
    }
    if (!key.startsWith('cards:')) return entry
    const kept = entry.data as KeptCards
    const cards = kept.cards.map((c) => (c.id === cardId ? { ...c, likeCount: c.likeCount + (on ? 1 : -1) } : c))
    return { ...entry, data: { ...kept, cards } }
  }
  correctScreens((key, entry) => setLike(key, entry, liked))
  return (result) =>
    correctScreens((key, entry) => {
      if (!/^(cards|likes):/.test(key)) return entry
      if (entry.at >= tappedAt) return { ...entry, at: 0 }
      if (result === 'changed' || (result === 'already' && key.startsWith('likes:'))) return entry
      const back = setLike(key, entry, !liked)
      return back && result === 'already' ? { ...back, at: 0 } : back
    })
}

// A card I saved (or deleted: null) shows at once on the kept screens, which load again on their next visit. Everything
// else they hold stays, so going back to the house does not wait.
function keepWritten(id: string, card: TreeCard | null, created = false): void {
  correctScreens((key, entry) => {
    if (key.startsWith('me:')) return undefined
    if (!key.startsWith('cards:')) return entry
    const kept = entry.data as KeptCards | HouseCards
    const cards = card ? kept.cards.map((c) => (c.id === id ? { ...c, ...card } : c)) : kept.cards.filter((c) => c.id !== id)
    if (!('total' in kept)) return { data: { ...kept, cards }, at: 0 }
    if (card && created && key === houseCardsKey(card))
      return { data: { ...kept, cards: [card, ...cards], total: kept.total + 1, mine: { id, createdAt: card.createdAt } }, at: 0 }
    const total = kept.total - (kept.cards.length - cards.length)
    return { data: { ...kept, cards, total, mine: !card && kept.mine?.id === id ? null : kept.mine }, at: 0 }
  })
  if (card) keptScreens().set(`cards:view:${id}`, { data: { cards: [card] }, at: Date.now() })
}

// A save with no clear answer may have reached the server, so what is kept is asked for again.
const doubtCards = () => correctScreens((key, entry) => (/^(cards|me):/.test(key) ? { ...entry, at: 0 } : entry))

// A page of a house's list, after the card `after` names.
async function fetchPage({ groupId, houseId }: CardPlace, after: HouseCards['next']) {
  const cards = supabase
    .from('tree_cards')
    .select(CARD_SELECT, { count: 'exact' })
    .eq('group_id', groupId)
    .eq('house_id', houseId)
    .eq('hidden', false)
  const { data, count, error } = await (after ? cards.or(`created_at.lt."${after.at}",and(created_at.eq."${after.at}",id.gt.${after.id})`) : cards)
    .order('created_at', { ascending: false })
    .order('id')
    .limit(CARDS_PAGE)
  if (error) throw error
  const last = data.at(-1)
  const next = last && (count ?? 0) > data.length ? { at: last.created_at, id: last.id } : null
  return { cards: data.map(toTreeCard), count: count ?? data.length, next }
}

const without = (cards: TreeCard[], known: TreeCard[]) => {
  const ids = new Set(known.map((c) => c.id))
  return cards.filter((c) => !ids.has(c.id))
}

// The first page of a house. Older pages already loaded stay after it, so coming back finds the list as long as it was;
// with a gap between them they go, as the cards in the gap would be missing.
export async function fetchHouseCards(place: CardPlace, userId: string): Promise<HouseCards> {
  const [{ cards, count, next }, mine] = await Promise.all([fetchPage(place, null), fetchMyLatest(userId, place)])
  const held = keptScreens().get(houseCardsKey(place))?.data as HouseCards | undefined
  const joint = next && held ? held.cards.findIndex((c) => c.id === next.id) : -1
  const older = held && joint >= 0 ? without(held.cards.slice(joint + 1), cards) : []
  return { cards: [...cards, ...older], total: count, mine, next: held && older.length > 0 ? held.next : next }
}

const loadingMore = new Map<string, Promise<void>>()

// Adds the next page to a house's kept list, and to the screens showing it. Asked twice at once, it loads once.
export function loadMoreCards(place: CardPlace): Promise<void> {
  const key = houseCardsKey(place)
  const after = (keptScreens().get(key)?.data as HouseCards | undefined)?.next
  if (!after) return Promise.resolve()
  const running = loadingMore.get(key)
  if (running) return running
  const load = fetchPage(place, after)
    .then((page) =>
      correctScreens((k, entry) => {
        const kept = entry.data as HouseCards
        // The list was loaded anew meanwhile and ends elsewhere.
        if (k !== key || kept.next?.id !== after.id) return entry
        return { ...entry, data: { ...kept, cards: [...kept.cards, ...without(page.cards, kept.cards)], next: page.next } }
      }),
    )
    .finally(() => loadingMore.delete(key))
  loadingMore.set(key, load)
  return load
}

export async function fetchCard(id: string): Promise<TreeCard | null> {
  const { data, error } = await supabase.from('tree_cards').select(CARD_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  // Gone since its list was loaded, so the list drops it too.
  if (!data) keepWritten(id, null)
  return data && toTreeCard(data)
}

export type MyCard = TreeCard & { houseNickname: string; groupName: string }

// Every card I wrote, newest first, with where each hangs.
// ponytail: at most 1000 rows (max_rows). One a day per house gets there in time; page it like a house's list then.
export async function fetchMyCards(userId: string): Promise<MyCard[]> {
  const { data, error } = await supabase
    .from('tree_cards')
    .select(`${CARD_SELECT}, house:profiles!tree_cards_house_id_fkey(nickname), groups!tree_cards_group_id_fkey(name)`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('id')
  if (error) throw error
  return data.map((row) => ({ ...toTreeCard(row), houseNickname: row.house.nickname, groupName: row.groups.name }))
}

async function fetchMyLatest(userId: string, { groupId, houseId }: CardPlace): Promise<MyLatest> {
  const { data, error } = await supabase
    .from('tree_cards')
    .select('id, created_at')
    .eq('user_id', userId)
    .eq('group_id', groupId)
    .eq('house_id', houseId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data && { id: data.id, createdAt: new Date(data.created_at) }
}

// One card a day per writer in each house. Asked anew: a second one would be refused after the letter is written.
export const fetchMyCardToday = async (userId: string, place: CardPlace): Promise<string | null> =>
  todaysCard(await fetchMyLatest(userId, place), new Date())

export async function hasHungCard(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('tree_cards').select('id').eq('user_id', userId).limit(1)
  if (error) throw error
  return data.length > 0
}

// The cards I liked show a filled heart. RLS lets a liker read their own likes.
// ponytail: at most 1000 rows (max_rows). Past that a liked card may open unfilled, and a tap corrects it; page it then.
export async function fetchMyLikes(userId: string): Promise<KeptLikes> {
  const { data, error } = await supabase.from('card_likes').select('card_id').eq('user_id', userId)
  if (error) throw error
  return { userId, cardIds: data.map((l) => l.card_id) }
}

const cardImages = () => supabase.storage.from('card-images')

// The pictures saved on this visit, by path, so a card just saved shows its own without downloading it.
const savedPictures = new Map<string, string>()

// Best effort, and never a picture some card still points to: a save whose reply was lost may have stored the path.
async function removeDrawing(path: string): Promise<void> {
  const used = await supabase.from('tree_cards').select('id').eq('drawing_path', path).limit(1)
  if (used.error || used.data.length > 0) return
  const { error } = await cardImages().remove([path])
  if (error) console.error('card image remove failed', error)
}

// FE-15: upload the new picture, write the row, then delete the picture the row no longer points to. When the row
// is refused, the picture just uploaded goes instead. The update policy matches the owner's own card whatever the
// deadline, so 0 rows (single() makes that PGRST116) means the card was deleted, e.g. in another tab.
async function writeCard(userId: string, input: CardInput, target: CardPlace | { id: string; drawingPath: string | null }): Promise<string> {
  const previous = 'id' in target ? target : null
  let drawing_path = input.drawing instanceof Blob ? null : input.drawing
  if (input.drawing instanceof Blob) {
    // card-images takes png and webp only; the type is the one the browser could encode.
    const type = input.drawing.type === 'image/webp' ? 'webp' : 'png'
    drawing_path = `${userId}/${crypto.randomUUID()}.${type}`
    const { error } = await cardImages().upload(drawing_path, input.drawing, { contentType: `image/${type}`, cacheControl: PICTURE_CACHE_SECONDS })
    if (error) throw error
    savedPictures.set(drawing_path, URL.createObjectURL(input.drawing))
  }
  const row = { template: input.template, letter: input.letter.trim(), stickers: input.stickers, drawing_path }
  const cards = supabase.from('tree_cards')
  const { data, error } = await ('id' in target
    ? cards.update(row).eq('id', target.id)
    : cards.insert({ ...row, group_id: target.groupId, house_id: target.houseId })
  )
    .select(CARD_SELECT)
    .single()
  if (error) {
    doubtCards()
    if (drawing_path && input.drawing instanceof Blob) await removeDrawing(drawing_path)
    throw previous && errorCode(error) === 'PGRST116' ? new CardGoneError() : error
  }
  keepWritten(data.id, toTreeCard(data), !previous)
  if (previous?.drawingPath && previous.drawingPath !== drawing_path) await removeDrawing(previous.drawingPath)
  return data.id
}

export const createCard = (userId: string, place: CardPlace, input: CardInput): Promise<string> => writeCard(userId, input, place)

export async function updateCard(card: Pick<TreeCard, 'id' | 'userId' | 'drawingPath'>, input: CardInput): Promise<void> {
  await writeCard(card.userId, input, card)
}

// 0 rows deleted (RLS, already gone) becomes an error instead of a silent success. The card's picture goes with it.
export async function deleteCard(id: string): Promise<void> {
  const { data, error } = await supabase.from('tree_cards').delete().eq('id', id).select('id, drawing_path').single()
  if (error) {
    doubtCards()
    throw error
  }
  keepWritten(id, null)
  if (data.drawing_path) await removeDrawing(data.drawing_path)
}

// The stored picture's bytes, for drawing on top of it. The browser has them already, as the card was on screen; should
// it hold them without CORS headers, which a canvas cannot export, they are downloaded. Deleting a card deletes its
// picture, so a missing picture is reported as the card gone when the card is gone too.
export async function downloadCardImage(card: { id: string; drawingPath: string }): Promise<Blob> {
  const held = await Promise.resolve()
    .then(() => fetch(cardImageUrl(card.drawingPath), { cache: 'force-cache', signal: AbortSignal.timeout(10_000) }))
    .then((r) => (r.ok ? r.blob() : null))
    .catch(() => null)
  if (held) return held
  const { data, error } = await cardImages().download(card.drawingPath)
  if (!error) return data
  const row = await supabase.from('tree_cards').select('id').eq('id', card.id).maybeSingle()
  throw !row.error && !row.data ? new CardGoneError() : error
}

export const cardImageUrl = (path: string): string =>
  savedPictures.get(path) ?? cardImages().getPublicUrl(path).data.publicUrl

export const avatarUrl = (path: string): string =>
  supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl

export type Liker = { userId: string; nickname: string; avatarPath: string | null }

// false: already liked (e.g. in another tab), which is the state we wanted but adds nothing to the count.
export async function likeCard(cardId: string): Promise<boolean> {
  const settle = keepLike(cardId, true)
  const { error } = await supabase.from('card_likes').insert({ card_id: cardId })
  settle(isUniqueViolation(error) ? 'already' : error ? 'failed' : 'changed')
  if (isUniqueViolation(error)) return false
  if (error) throw error
  return true
}

// false: there was no like to remove.
export async function unlikeCard(cardId: string, userId: string): Promise<boolean> {
  const settle = keepLike(cardId, false)
  const { data, error } = await supabase
    .from('card_likes')
    .delete()
    .eq('card_id', cardId)
    .eq('user_id', userId)
    .select('card_id')
  settle(error ? 'failed' : data.length ? 'changed' : 'already')
  if (error) throw error
  return data.length > 0
}

// RLS returns every liker only to the card's author; anyone else gets at most their own like.
export async function fetchLikers(cardId: string): Promise<Liker[]> {
  const { data, error } = await supabase
    .from('card_likes')
    .select('user_id, profiles!card_likes_user_id_fkey(nickname, avatar_path)')
    .eq('card_id', cardId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map(({ user_id, profiles }) => ({ userId: user_id, nickname: profiles.nickname, avatarPath: profiles.avatar_path }))
}

export type ReportTarget = 'card' | 'comment' | 'profile'

// Ids match the reports.reason check in BE-03.
export const REPORT_REASONS = [
  { id: 'abuse', label: '욕설·비하' },
  { id: 'sexual', label: '성적인 내용' },
  { id: 'spam', label: '광고·홍보' },
  { id: 'privacy', label: '개인정보 노출' },
  { id: 'other', label: '기타' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['id']

export type ReportResult = 'ok' | 'already' | 'missing' | 'rate_limited'

export async function report(targetType: ReportTarget, targetId: string, reason: ReportReason): Promise<ReportResult> {
  const { error } = await supabase.from('reports').insert({ target_type: targetType, target_id: targetId, reason })
  if (isUniqueViolation(error)) return 'already'
  const raised = raisedMessage(error)
  if (raised === 'target_not_found') return 'missing'
  if (raised === 'rate_limited') return 'rate_limited'
  if (error) throw error
  return 'ok'
}

// The cards ‹ › walk: those of the card's house, kept as the house keeps them. after: the cards walked so far; when
// they are all there is, the next page is loaded.
export async function deckCards(place: CardPlace, userId: string, after?: string[]): Promise<TreeCard[]> {
  const key = houseCardsKey(place)
  const held = () => (keptScreens().get(key)?.data as HouseCards | undefined)?.cards
  if (!held()) {
    const into = keptScreens()
    const data = await fetchHouseCards(place, userId)
    // The house may have loaded meanwhile, and its screen shows that very list.
    if (!held()) into.set(key, { data, at: Date.now() })
    if (!held()) return data.cards
  }
  if (after && held()!.every((c) => after.includes(c.id))) await loadMoreCards(place)
  return held() ?? []
}
