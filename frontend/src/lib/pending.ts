import type { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js'
import type { GiftBoxInput } from '../features/gift/gift'
import { supabase } from './supabase'

// RPCs the backend specs define but the DB does not have yet, typed from each spec's interface section.
// When one ships: regenerate database.types.ts, delete its entry here, and move the callers typecheck
// flags to supabase.rpc. Delete this file once the map is empty.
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

const untyped = supabase as unknown as SupabaseClient

export async function pendingRpc<N extends keyof PendingRpcs>(
  name: N,
  args: PendingRpcs[N]['args'],
): Promise<PostgrestSingleResponse<PendingRpcs[N]['returns']>> {
  return untyped.rpc(name, args)
}
