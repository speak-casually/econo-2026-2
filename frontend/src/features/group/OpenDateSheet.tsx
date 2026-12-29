import { useState } from 'react'
import { Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { raisedMessage } from '../../lib/errors'
import { fromKstInputs, kstInputs } from '../../lib/kst'
import { correctScreens } from '../../lib/screenData'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import { setOpenDate, type Round } from './home'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

// The bounds set_open_date checks. A year is 365 days here, so a leap day never lets through what the server refuses.
export const openDateAllowed = (openAt: Date, now: Date): boolean =>
  openAt.getTime() >= now.getTime() + 10 * MINUTE && openAt.getTime() <= now.getTime() + 365 * DAY

const OUT_OF_RANGE = '지금부터 10분 뒤에서 1년 안으로 골라 주세요'

const FAILURE: Record<string, string> = {
  invalid_open_date: OUT_OF_RANGE,
  not_leader: '그룹장만 개봉일을 정할 수 있어요',
  already_opened: '방금 선물이 열렸어요. 다음 개봉일은 닫고 다시 정해 주세요',
  not_opened_yet: '아직 열리지 않은 개봉일이 있어요. 잠시 후 다시 확인해 주세요',
}

// moving: the round whose date changes; null sets a new round's. hasGifts: gifts from the last round still lie in the
// houses and go to 지난 선물 with it. Both stay as they were when the sheet opened: the round may open meanwhile, and a
// save must then be refused, not start the next round.
export function OpenDateSheet({
  groupId,
  onSet,
  onClose,
  ...opened
}: {
  groupId: string
  moving: Round | null
  hasGifts: boolean
  onSet(round: Round): void
  onClose(): void
}) {
  const [{ moving, hasGifts }] = useState(opened)
  const [now] = useState(() => new Date())
  const [picked, setPicked] = useState(() =>
    moving ? kstInputs(moving.openAt) : { date: kstInputs(new Date(now.getTime() + 7 * DAY)).date, time: '20:00' },
  )
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const openAt = fromKstInputs(picked.date, picked.time)
  const allowed = !!openAt && openDateAllowed(openAt, now)
  const [, month, day] = picked.date.split('-').map(Number)

  function pick(next: Partial<typeof picked>) {
    setPicked((p) => ({ ...p, ...next }))
    setFailure(null)
  }

  async function save() {
    if (!openAt || saving) return
    // The sheet may have been open for a while.
    if (!openDateAllowed(openAt, new Date())) return setFailure(OUT_OF_RANGE)
    setSaving(true)
    try {
      onSet(await setOpenDate(groupId, openAt, moving))
    } catch (e) {
      console.error('open date save failed', e)
      // The group on screen is out of date: load it again behind the sheet.
      if (['already_opened', 'not_opened_yet'].includes(raisedMessage(e) ?? '')) correctScreens((_, entry) => ({ ...entry, at: 0 }))
      setFailure(FAILURE[raisedMessage(e) ?? ''] ?? SAVE_FAILURE_MESSAGE.failed)
      setSaving(false)
    }
  }

  const warning = failure ?? (openAt && !allowed ? OUT_OF_RANGE : null)
  return (
    <Sheet aria-labelledby="open-date-title" locked={saving} onClose={onClose}>
      <h2 className="hand" id="open-date-title">
        언제 함께 열까요?
      </h2>
      <div className="stack">
        <div className="row" style={{ gap: 8 }}>
          <input
            type="date"
            className="input grow min-w-0"
            aria-label="개봉 날짜"
            value={picked.date}
            min={kstInputs(now).date}
            max={kstInputs(new Date(now.getTime() + 365 * DAY)).date}
            readOnly={saving}
            onChange={(e) => pick({ date: e.target.value })}
          />
          <input
            type="time"
            className="input grow min-w-0"
            aria-label="개봉 시각"
            value={picked.time}
            readOnly={saving}
            onChange={(e) => pick({ time: e.target.value.slice(0, 5) })}
          />
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          이 시각까지 선물을 보낼 수 있어요
          {hasGifts && (
            <>
              <br />
              지금 방에 있는 선물은 지난 선물로 옮겨져요
            </>
          )}
        </p>
        {warning && (
          <div className="notice warn" role="alert">
            <Icon name="info" />
            <span>{warning}</span>
          </div>
        )}
        <button type="button" className="btn primary block tnum" disabled={!allowed || saving} onClick={save}>
          {saving ? '정하는 중…' : openAt ? `${month}월 ${day}일 ${picked.time}에 열기` : '날짜와 시각을 골라 주세요'}
        </button>
        <button type="button" className="btn block" disabled={saving} onClick={onClose}>
          닫기
        </button>
      </div>
    </Sheet>
  )
}
