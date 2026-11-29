import type { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js'
import type { GiftBoxInput } from '../features/gift/gift'
import type { Database } from './database.types'
import { supabase } from './supabase'

// RPCs and tables the backend specs define but the DB does not have yet, typed from each spec's interface
// section. When one ships: regenerate database.types.ts, delete its entry here, and move the callers
// typecheck flags to supabase.rpc or supabase.from. Delete this file once both maps are empty.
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
}

// Row types; the client only reads these tables.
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
}

type Public = Database['public']
type WithPendingTables = Omit<Database, 'public'> & {
  public: Omit<Public, 'Tables'> & {
    Tables: Public['Tables'] & {
      [T in keyof PendingTables]: {
        Row: PendingTables[T]
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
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

export const pendingFrom = <T extends keyof PendingTables>(table: T) => withPendingTables.from(table)

// PostgREST's code for a table missing from its schema cache, which a pending table is until it ships.
export const PENDING_TABLE_MISSING = 'PGRST205'
