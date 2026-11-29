import type { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js'
import type { GiftBoxInput, GiftKind } from '../features/gift/gift'
import type { Database } from './database.types'
import { supabase } from './supabase'

// RPCs, tables and columns the backend specs define but the DB does not have yet, typed from each spec's
// interface section. When one ships: regenerate database.types.ts, delete its entry here, and move the callers
// typecheck flags to supabase.rpc or supabase.from. Delete this file once all three maps are empty.
export type PendingRpcs = {
  // BE-06, BE-08
  create_group: {
    args: { p_name: string; p_all_manito: boolean; p_manito_box?: GiftBoxInput }
    returns: { group_id: string; invite_code: string }[]
  }
  get_invite: {
    args: { p_code: string }
    // group_id is null unless the caller is a member. An unknown code returns no rows.
    returns: { group_id: string | null; name: string; member_count: number; all_manito: boolean; is_member: boolean }[]
  }
  join_group: {
    args: { p_code: string; p_manito_box?: GiftBoxInput }
    returns: string
  }
  // BE-07
  place_gift: {
    args: { p_group_id: string; p_kind: GiftKind; p_recipient_id: string | null; p_box: GiftBoxInput }
    returns: string
  }
  update_gift: {
    args: { p_box_id: string; p_box: GiftBoxInput }
    returns: null
  }
  delete_gift: {
    args: { p_box_id: string }
    returns: null
  }
  // BE-01 change
  set_notify_channel: {
    args: { p_channel: 'kakao' | 'email'; p_email: string | null }
    returns: null
  }
  kakao_message_ready: {
    args: Record<string, never>
    returns: boolean
  }
  // BE-11
  open_gift: {
    args: { p_box_id: string }
    returns: {
      box_id: string
      kind: GiftKind
      opened_at: string
      sender: { id: string; nickname: string; avatar_path: string | null }
      letter: string | null
      photo_paths: string[]
      youtube_id: string | null
    }
  }
}

// Row types.
export type PendingTables = {
  // BE-10
  draws: {
    group_id: string
    seed: number
    mode: 'manual' | 'auto'
    assigned_box_ids: string[]
    undelivered_box_ids: string[]
    executed_at: string
  }
  // BE-11
  gift_replies: { box_id: string; message: string; created_at: string }
}

// What the client may insert into a pending table; a table missing here is read-only.
type PendingInserts = {
  gift_replies: { box_id: string; message: string }
}

// Columns the specs add to tables that already exist; the client only reads these.
export type PendingColumns = {
  // BE-01 change
  user_settings: { notify_channel: 'kakao' | 'email' | null; notify_email: string | null }
}

type Public = Database['public']
type WithPendingTables = Omit<Database, 'public'> & {
  public: Omit<Public, 'Tables'> & {
    Tables: Public['Tables'] & {
      [T in keyof PendingTables]: {
        Row: PendingTables[T]
        Insert: T extends keyof PendingInserts ? PendingInserts[T] : Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
    } & {
      [T in keyof PendingColumns]: { Row: PendingColumns[T] }
    }
  }
}

const untyped = supabase as unknown as SupabaseClient

export async function pendingRpc<N extends keyof PendingRpcs>(
  name: N,
  args: PendingRpcs[N]['args'],
): Promise<PostgrestSingleResponse<PendingRpcs[N]['returns']>> {
  return untyped.rpc(name, args)
}

const withPendingTables = supabase as unknown as SupabaseClient<WithPendingTables>

export const pendingFrom = <T extends keyof PendingTables | keyof PendingColumns>(table: T) =>
  withPendingTables.from(table)

// PostgREST's code for a table missing from its schema cache, which a pending table is until it ships.
export const PENDING_TABLE_MISSING = 'PGRST205'

// Postgres's undefined_column, which PostgREST returns as 400 when a select names a pending column.
export const PENDING_COLUMN_MISSING = '42703'
