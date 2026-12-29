import type { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js'
import type { GiftKind } from '../features/gift/gift'
import { supabase } from './supabase'

// What an RPC that returns jsonb answers with, which database.types.ts can only call Json.
export type PendingRpcs = {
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

const untyped = supabase as unknown as SupabaseClient

export async function pendingRpc<N extends keyof PendingRpcs>(
  name: N,
  args: PendingRpcs[N]['args'],
): Promise<PostgrestSingleResponse<PendingRpcs[N]['returns']>> {
  return untyped.rpc(name, args)
}
