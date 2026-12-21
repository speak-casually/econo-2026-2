import type { Tables } from '../../lib/database.types'
import { raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { countChars } from '../../lib/text'

export const INQUIRY_MAX = 1000

// One message of my thread with the operators (BE-18). The thread is always mine, so only who wrote it matters.
// readAt: when the other side read it.
export type InquiryMessage = { id: number; sender: 'user' | 'admin'; body: string; createdAt: Date; readAt: Date | null }

type Row = Pick<Tables<'inquiry_messages'>, 'id' | 'sender' | 'body' | 'created_at' | 'read_at'>

const toMessage = (row: Row): InquiryMessage => ({
  id: row.id,
  sender: row.sender === 'admin' ? 'admin' : 'user',
  body: row.body,
  createdAt: new Date(row.created_at),
  readAt: row.read_at === null ? null : new Date(row.read_at),
})

// The body as send_inquiry stores it, trimmed; null when it would be refused (invalid_body).
export function inquiryBody(raw: string): string | null {
  const body = raw.trim()
  const length = countChars(body)
  return length >= 1 && length <= INQUIRY_MAX ? body : null
}

// Oldest first, each id once. A row that comes twice (a poll and my own send both bring it) keeps its latest copy.
export function mergeMessages(shown: InquiryMessage[], incoming: InquiryMessage[]): InquiryMessage[] {
  const byId = new Map(shown.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

export const hasUnreadReply = (messages: InquiryMessage[]): boolean =>
  messages.some((m) => m.sender === 'admin' && m.readAt === null)

const SEND_FAILED = '보내지 못했어요. 잠시 후 다시 시도해 주세요'

// The codes BE-18's send_inquiry raises.
const FAILURE_MESSAGE = new Map<unknown, string>([
  ['invalid_body', `메시지를 1~${INQUIRY_MAX}자로 적어 주세요`],
  ['rate_limited', '잠시 후 다시 시도해 주세요'],
  ['profile_required', '프로필을 먼저 만들어 주세요'],
])

export const inquiryFailureMessage = (e: unknown): string => FAILURE_MESSAGE.get(raisedMessage(e)) ?? SEND_FAILED

// My messages after id `after`, oldest first. RLS answers with my own thread only.
export async function fetchInquiry(after: number): Promise<InquiryMessage[]> {
  const { data, error } = await supabase
    .from('inquiry_messages')
    .select('id, sender, body, created_at, read_at')
    .gt('id', after)
    .order('id')
  if (error) throw error
  return data.map(toMessage)
}

export async function sendInquiry(body: string): Promise<InquiryMessage> {
  const { data, error } = await supabase.rpc('send_inquiry', { p_body: body })
  if (error) throw error
  return toMessage(data)
}

export async function markInquiryRead(): Promise<void> {
  const { error } = await supabase.rpc('mark_inquiry_read')
  if (error) throw error
}

// An operator reply I have not seen: the dot on the my page's 문의하기 row.
export async function fetchInquiryUnread(): Promise<boolean> {
  const { count, error } = await supabase
    .from('inquiry_messages')
    .select('id', { count: 'exact', head: true })
    .eq('sender', 'admin')
    .is('read_at', null)
  if (error) throw error
  return (count ?? 0) > 0
}
