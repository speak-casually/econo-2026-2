import type { SupabaseClient } from '@supabase/supabase-js'
import { raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { TOSS } from '../../lib/toss'
import type { InquiryMessage } from '../inquiry/inquiry'
import { REPORT_REASONS } from '../tree/api'

export type ReportTarget = 'card' | 'comment' | 'profile' | 'gift'

// preview is null when the target is gone. hidden: a hidden card, comment or gift, or a reset profile.
export type ReportRow = {
  target: ReportTarget
  id: string
  count: number
  reasons: { label: string; count: number }[]
  lastAt: Date
  preview: string | null
  hidden: boolean
}

export type GroupStatus = { id: string; name: string; members: number; boxes: number; manitos: number; drawnAt: Date | null }

export type Metric = { label: string; numerator: number; denominator: number }

// One user's thread. waiting: it holds a message no operator has answered or closed.
export type InquiryThread = { userId: string; nickname: string; lastBody: string; lastAt: Date; waiting: boolean }

export type AdminData = { reports: ReportRow[]; inquiries: InquiryThread[]; groups: GroupStatus[]; metrics: Metric[] }

type Raw = Record<string, unknown>

const rows = (data: unknown): Raw[] => {
  if (!Array.isArray(data)) throw new Error('admin rpc: expected rows')
  return data as Raw[]
}
const text = (v: unknown): string => {
  if (typeof v !== 'string') throw new Error(`admin rpc: expected text, got ${typeof v}`)
  return v
}
const int = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`admin rpc: expected a number, got ${typeof v}`)
  return v
}
const time = (v: unknown): Date => {
  const d = new Date(text(v))
  if (Number.isNaN(d.getTime())) throw new Error('admin rpc: expected a time')
  return d
}

const TARGETS: readonly string[] = ['card', 'comment', 'profile', 'gift'] satisfies ReportTarget[]
const REASON_LABEL: Record<string, string> = Object.fromEntries(REPORT_REASONS.map((r) => [r.id, r.label]))

// Reasons in the order the report buttons list them; one the app does not know keeps its raw name, after those.
export function parseReports(data: unknown): ReportRow[] {
  return rows(data).map((r) => {
    const target = text(r.target_type)
    if (!TARGETS.includes(target)) throw new Error(`admin rpc: unknown target type ${target}`)
    const counts = (r.reason_counts ?? {}) as Raw
    const known = REPORT_REASONS.map((x) => x.id as string)
    const order = [...known.filter((id) => id in counts), ...Object.keys(counts).filter((id) => !known.includes(id))]
    return {
      target: target as ReportTarget,
      id: text(r.target_id),
      count: int(r.report_count),
      reasons: order.map((id) => ({ label: REASON_LABEL[id] ?? id, count: int(counts[id]) })),
      lastAt: time(r.last_reported_at),
      preview: r.preview == null ? null : text(r.preview),
      hidden: r.hidden === true,
    }
  })
}

export function parseInquiries(data: unknown): InquiryThread[] {
  return rows(data).map((r) => ({
    userId: text(r.user_id),
    nickname: text(r.nickname),
    lastBody: text(r.last_body),
    lastAt: time(r.last_at),
    waiting: r.waiting === true,
  }))
}

export function parseThread(data: unknown): InquiryMessage[] {
  return rows(data).map((r) => ({
    id: int(r.id),
    sender: r.sender === 'admin' ? 'admin' : 'user',
    body: text(r.body),
    createdAt: time(r.created_at),
    readAt: r.read_at == null ? null : time(r.read_at),
  }))
}

export function parseGroupStatus(data: unknown): GroupStatus[] {
  return rows(data).map((r) => ({
    id: text(r.group_id),
    name: text(r.name),
    members: int(r.member_count),
    boxes: int(r.box_count),
    manitos: int(r.manito_count),
    drawnAt: r.drawn_at == null ? null : time(r.drawn_at),
  }))
}

const METRIC_LABEL: Record<string, string> = {
  card_rate: '카드 작성률',
  gift_sent_rate: '선물 1회 이상 멤버',
  groups_all_sent: '미작성자 0명 그룹',
  groups_all_received: '미수령자 0명 그룹',
  open_rate: '12/25 당일 개봉률',
  group_join_rate: '그룹 참여율',
}
const GROUP_KIND = [
  ['_normal', '일반 그룹'],
  ['_all_manito', '마니또 그룹'],
] as const

// admin_metrics names a group metric `<metric>_normal` or `<metric>_all_manito`. A name the app does not know is
// shown as it came.
export function metricLabel(metric: string): string {
  for (const [suffix, kind] of GROUP_KIND) {
    const base = METRIC_LABEL[metric.slice(0, -suffix.length)]
    if (metric.endsWith(suffix) && base) return `${kind} · ${base}`
  }
  return METRIC_LABEL[metric] ?? metric
}

export function parseMetrics(data: unknown): Metric[] {
  return rows(data).map((r) => ({
    label: metricLabel(text(r.metric)),
    numerator: int(r.numerator),
    denominator: int(r.denominator),
  }))
}

// null when nothing is in the denominator yet.
export const ratePercent = (numerator: number, denominator: number): number | null =>
  denominator > 0 ? (numerator / denominator) * 100 : null

export function formatRate(numerator: number, denominator: number): string {
  const percent = ratePercent(numerator, denominator)
  return `${percent === null ? '-' : `${percent.toFixed(1)}%`} (${numerator}/${denominator})`
}

// The generated database types predate BE-13, so the admin functions are called through an untyped client and
// their rows are parsed above.
const untyped = supabase as unknown as SupabaseClient

async function rpc(name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await untyped.rpc(name, args)
  if (error) throw error
  return data
}

export async function fetchAdminData(): Promise<AdminData> {
  const [reports, inquiries, groups, metrics] = await Promise.all([
    rpc('admin_list_reports'),
    rpc('admin_list_inquiries'),
    rpc('admin_group_status'),
    rpc('admin_metrics'),
  ])
  return {
    reports: parseReports(reports),
    inquiries: parseInquiries(inquiries),
    groups: parseGroupStatus(groups),
    // open_rate counts what was opened by 12/25, which says nothing where each group picks its own day.
    metrics: parseMetrics(TOSS ? rows(metrics).filter((r) => !String(r.metric).startsWith('open_rate')) : metrics),
  }
}

export const setCardHidden = (cardId: string, hidden: boolean): Promise<unknown> =>
  rpc('admin_set_card_hidden', { p_card_id: cardId, p_hidden: hidden })

export const setCommentHidden = (commentId: string, hidden: boolean): Promise<unknown> =>
  rpc('admin_set_comment_hidden', { p_comment_id: commentId, p_hidden: hidden })

export const setGiftHidden = (boxId: string, hidden: boolean): Promise<unknown> =>
  rpc('admin_set_gift_hidden', { p_box_id: boxId, p_hidden: hidden })

export const fetchThread = async (userId: string): Promise<InquiryMessage[]> =>
  parseThread(await rpc('admin_get_inquiry', { p_user_id: userId }))

// lastId: the newest message on screen. One that came after it stays waiting.
export const replyInquiry = (userId: string, body: string, lastId: number): Promise<unknown> =>
  rpc('admin_reply_inquiry', { p_user_id: userId, p_body: body, p_last_id: lastId })

export const closeInquiry = (userId: string, lastId: number): Promise<unknown> =>
  rpc('admin_close_inquiry', { p_user_id: userId, p_last_id: lastId })

export const resetProfile = (userId: string): Promise<unknown> => rpc('admin_reset_profile', { p_user_id: userId })

export function adminFailureMessage(e: unknown): string {
  const code = raisedMessage(e)
  if (code === 'forbidden') return '관리자만 볼 수 있어요'
  if (code === 'target_not_found') return '대상을 찾을 수 없어요'
  return '잠시 후 다시 시도해 주세요'
}
