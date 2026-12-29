import { useState } from 'react'
import { Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { raisedMessage } from '../../lib/errors'
import { fromKstInputs, kstInputs } from '../../lib/kst'
import { correctScreens } from '../../lib/screenData'
import { SAVE_FAILURE_MESSAGE } from '../tree/card'
import { setOpenDate, type Round } from './home'
import { DAY, OPEN_DATE_FAILURE, openDateError } from './openDate'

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
  const [openedAt] = useState(() => new Date())
  const [picked, setPicked] = useState(() =>
    moving ? kstInputs(moving.openAt) : { date: kstInputs(new Date(openedAt.getTime() + 7 * DAY)).date, time: '20:00' },
  )
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const openAt = fromKstInputs(picked.date, picked.time)
  const validationError = openAt ? openDateError(openAt, openedAt, moving?.openAt) : null
  const allowed = !!openAt && !validationError
  const [, month, day] = picked.date.split('-').map(Number)

  function pick(next: Partial<typeof picked>) {
    setPicked((p) => ({ ...p, ...next }))
    setFailure(null)
  }

  async function save() {
    if (!openAt || saving) return
    const liveError = openDateError(openAt, new Date(), moving?.openAt)
    if (liveError) return setFailure(OPEN_DATE_FAILURE[liveError])
    setSaving(true)
    try {
      onSet(await setOpenDate(groupId, openAt, moving))
    } catch (e) {
      console.error('open date save failed', e)
      // The group on screen is out of date: load it again behind the sheet.
      if (['already_opened', 'not_opened_yet'].includes(raisedMessage(e) ?? '')) correctScreens((_, entry) => ({ ...entry, at: 0 }))
      setFailure(OPEN_DATE_FAILURE[raisedMessage(e) ?? ''] ?? SAVE_FAILURE_MESSAGE.failed)
      setSaving(false)
    }
  }

  const warning = failure ?? (validationError ? OPEN_DATE_FAILURE[validationError] : null)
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
            min={kstInputs(openedAt).date}
            max={kstInputs(new Date(openedAt.getTime() + 365 * DAY)).date}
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
          {!moving && (
            <>
              <br />
              정하고 나면 24시간 안으로는 앞당길 수 없어요
            </>
          )}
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
