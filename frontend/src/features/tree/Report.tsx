import { useState } from 'react'
import { toast } from '../../design/toast'
import { NOT_OPEN_MESSAGE, refusedBeforeOpen } from '../../lib/errors'
import { report, REPORT_REASONS, type ReportReason, type ReportResult, type ReportTarget } from './api'
import { SAVE_FAILURE_MESSAGE } from './card'

const REPORT_NOTICE: Record<Exclude<ReportResult, 'missing'>, string> = {
  ok: '신고했어요',
  already: '이미 신고했어요',
  rate_limited: '잠시 후 다시 시도해 주세요',
}
const MISSING_TARGET: Record<ReportTarget, string> = { card: '카드를 찾을 수 없어요', comment: '댓글을 찾을 수 없어요', profile: '프로필을 찾을 수 없어요' }

// Results show as toasts, which sit above an open sheet too.
export function useReport(targetType: ReportTarget, targetId: string, notOpen: boolean) {
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)

  async function send(reason: ReportReason) {
    setPicking(false)
    setBusy(true)
    try {
      const result = await report(targetType, targetId, reason)
      toast(result === 'missing' ? MISSING_TARGET[targetType] : REPORT_NOTICE[result])
    } catch (e) {
      console.error('report failed', e)
      toast(refusedBeforeOpen(e, notOpen) ? NOT_OPEN_MESSAGE : SAVE_FAILURE_MESSAGE.failed)
    } finally {
      setBusy(false)
    }
  }

  return { start: () => setPicking(true), send, cancel: () => setPicking(false), picking, busy }
}

export function ReportReasons({ reporting }: { reporting: ReturnType<typeof useReport> }) {
  if (!reporting.picking) return null
  return (
    <div className="reasons" role="group" aria-label="신고 사유">
      {REPORT_REASONS.map(({ id, label }) => (
        <button key={id} type="button" onClick={() => reporting.send(id)} className="btn sm">
          {label}
        </button>
      ))}
      <button type="button" onClick={reporting.cancel} className="btn sm" style={{ background: 'transparent' }}>
        취소
      </button>
    </div>
  )
}
