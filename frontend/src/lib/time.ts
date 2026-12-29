import { supabase } from './supabase'

// openAt is only for the website's contact screens. When gifts open is each group's own round (features/group/home.ts).
export type AppConfig = { serviceOpenAt: Date; openAt: Date }

let appConfig: Promise<AppConfig> | undefined

export function fetchAppConfig(): Promise<AppConfig> {
  appConfig ??= loadAppConfig().catch((e) => {
    appConfig = undefined
    throw e
  })
  return appConfig
}

export { formatKst } from './kst'

async function loadAppConfig(): Promise<AppConfig> {
  const { data, error } = await supabase
    .from('app_config')
    .select('service_open_at, open_at')
    .single()
  if (error) throw error
  return { serviceOpenAt: new Date(data.service_open_at), openAt: new Date(data.open_at) }
}

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000
// Days since the epoch in KST, so two times on the same Korean calendar day give the same number.
export const kstDay = (d: Date) => Math.floor((d.getTime() + KST_OFFSET_MS) / DAY_MS)

export const dDayKst = (now: Date, target: Date): number => kstDay(target) - kstDay(now)
export const msUntilNextKstDay = (now: Date): number => DAY_MS - ((now.getTime() + KST_OFFSET_MS) % DAY_MS)

// Until service_open_at only admins may write; everyone may read (BE-01 is_service_open).
export const isBeforeOpen = (serviceOpenAt: Date, now: Date, isAdmin: boolean): boolean => !isAdmin && now < serviceOpenAt

// D-n before target's day, D-DAY on it, null after.
export function dDayLabel(now: Date, target: Date): string | null {
  const d = dDayKst(now, target)
  return d > 0 ? `D-${d}` : d === 0 ? 'D-DAY' : null
}

// none: the group has no open date yet. gifting: gifts can be sent until it. opened: it has passed.
export type Phase = 'none' | 'gifting' | 'opened'

export const phaseAt = (openAt: Date | null, now: Date): Phase => (!openAt ? 'none' : now >= openAt ? 'opened' : 'gifting')
