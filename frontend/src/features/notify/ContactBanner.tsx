import { Icon } from '../../design/Svg'
import { TOSS } from '../../lib/toss'
import { PushBanner } from './PushBanner'
import { fetchNotifyFallback, useNotifySheet, type NotifyFallback } from './notify'

// FE-16: someone with no contact for the 12/25 notice, before open time. The locked sheet normally keeps this away;
// it is the way back in after a sheet skipped on a load error.
export function ContactBanner({ me, onChange }: { me: string; onChange(f: NotifyFallback): void }) {
  const openNotifySheet = useNotifySheet()
  async function register() {
    await openNotifySheet()
    try {
      onChange(await fetchNotifyFallback(me))
    } catch (e) {
      console.error('notify fallback reload failed', e)
    }
  }
  if (TOSS) return <PushBanner onDone={() => onChange(null)} />
  return (
    <div className="notice warn" role="status">
      <Icon name="bell" />
      <div className="grow stack" style={{ gap: 8 }}>
        <span>12/25 알림을 받을 연락처가 없어요</span>
        <button type="button" onClick={register} className="btn sm">
          연락처 등록하기
        </button>
      </div>
    </div>
  )
}
