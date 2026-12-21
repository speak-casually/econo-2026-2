import { supabase } from './supabase'

export type AppConfig = {
  serviceOpenAt: Date
  deadlineAt: Date
  openAt: Date
  treeDeadlineAt: Date
  reactDeadlineAt: Date
}

let appConfig: Promise<AppConfig> | undefined
let resolvedConfig: AppConfig | undefined

export const peekAppConfig = (): AppConfig | undefined => resolvedConfig

export function fetchAppConfig(): Promise<AppConfig> {
  appConfig ??= loadAppConfig()
    .then((config) => {
      resolvedConfig = config
      return config
    })
    .catch((e) => {
      appConfig = undefined
      throw e
    })
  return appConfig
}

export { formatKst } from './kst'

async function loadAppConfig(): Promise<AppConfig> {
  const { data, error } = await supabase
    .from('app_config')
    .select('service_open_at, deadline_at, open_at, tree_deadline_at, react_deadline_at')
    .single()
  if (error) throw error
  return {
    serviceOpenAt: new Date(data.service_open_at),
    deadlineAt: new Date(data.deadline_at),
    openAt: new Date(data.open_at),
    treeDeadlineAt: new Date(data.tree_deadline_at),
    reactDeadlineAt: new Date(data.react_deadline_at),
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000
// Days since the epoch in KST, so two times on the same Korean calendar day give the same number.
export const kstDay = (d: Date) => Math.floor((d.getTime() + KST_OFFSET_MS) / DAY_MS)
const CHRISTMAS = new Date('2026-12-25T00:00:00+09:00')

export const dDayKst = (now: Date, target: Date = CHRISTMAS): number => kstDay(target) - kstDay(now)
export const msUntilNextKstDay = (now: Date): number => DAY_MS - ((now.getTime() + KST_OFFSET_MS) % DAY_MS)

// Likes and thank-you replies close at react_deadline_at; both insert policies use the same `now() < deadline`.
export const reactionsClosed = (now: Date, reactDeadlineAt: Date): boolean => now >= reactDeadlineAt

// Until service_open_at only admins may write; everyone may read (BE-01 is_service_open).
export const isBeforeOpen = (serviceOpenAt: Date, now: Date, isAdmin: boolean): boolean => !isAdmin && now < serviceOpenAt

// D-n before Christmas, D-DAY on it, null after.
export function dDayLabel(now: Date, target?: Date): string | null {
  const d = dDayKst(now, target)
  return d > 0 ? `D-${d}` : d === 0 ? 'D-DAY' : null
}

// gifting: groups and gifts can change. waiting: past the deadline, boxes still locked. opened: open_at has passed.
export type Phase = 'gifting' | 'waiting' | 'opened'

export type PhaseTimes = Pick<AppConfig, 'deadlineAt' | 'openAt'>

export const phaseAt = ({ deadlineAt, openAt }: PhaseTimes, now: Date): Phase =>
  now >= openAt ? 'opened' : now >= deadlineAt ? 'waiting' : 'gifting'

// When phaseAt next changes, null once opened.
export const nextPhaseChange = ({ deadlineAt, openAt }: PhaseTimes, now: Date): Date | null =>
  now < deadlineAt ? deadlineAt : now < openAt ? openAt : null
