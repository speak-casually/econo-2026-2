import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { supabase } from './supabase'

// Tables the backend specs define but the DB does not have yet, typed from each spec's interface section.
// When one ships: regenerate database.types.ts, delete its entry here, and move the callers typecheck
// flags to supabase.from. Delete this file once the map is empty.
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

const withPendingTables = supabase as unknown as SupabaseClient<WithPendingTables>

export const pendingFrom = <T extends keyof PendingTables>(table: T) => withPendingTables.from(table)

// PostgREST's code for a table missing from its schema cache, which a pending table is until it ships.
export const PENDING_TABLE_MISSING = 'PGRST205'
