const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export type OpenDateError = 'past' | 'too_far' | 'too_soon' | 'open_date_too_soon'

export const OPEN_DATE_FAILURE: Record<string, string> = {
  past: '이미 지난 시각은 고를 수 없어요',
  too_far: '지금부터 1년 안으로 골라 주세요',
  too_soon: '지금부터 10분 이후로 골라 주세요',
  invalid_open_date: '지금부터 10분 이후에서 1년 안으로 골라 주세요',
  open_date_too_soon: '앞당길 때는 친구들이 준비할 수 있게 24시간 넘게 남겨 주세요',
  not_leader: '그룹장만 개봉일을 정할 수 있어요',
  already_opened: '방금 선물이 열렸어요. 다음 개봉일은 닫고 다시 정해 주세요',
  not_opened_yet: '아직 열리지 않은 개봉일이 있어요. 잠시 후 다시 확인해 주세요',
}

export function openDateError(openAt: Date, now: Date, currentOpenAt: Date | null = null): OpenDateError | null {
  const target = openAt.getTime()
  const nowMs = now.getTime()
  if (Number.isNaN(target) || target < nowMs) return 'past'
  if (target > nowMs + 365 * DAY) return 'too_far'
  if (currentOpenAt && target < currentOpenAt.getTime()) {
    return target < nowMs + 24 * HOUR ? 'open_date_too_soon' : null
  }
  return target < nowMs + 10 * MINUTE ? 'too_soon' : null
}
