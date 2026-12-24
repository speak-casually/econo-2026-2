import { useEffect, useState } from 'react'
import { Icon } from '../../design/Svg'
import { TOSS } from '../../lib/toss'
import { fetchNotifyFallback, useNotifySheet, useNotifySheetCloses, type NotifyFallback } from './notify'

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
  if (TOSS) return null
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

// The home's banner, which loads on its own and again whenever a sheet closes. beforeOpen comes from the home's config.
export function HomeContactBanner({ me, beforeOpen }: { me: string; beforeOpen: boolean }) {
  const closes = useNotifySheetCloses()
  const [fallback, setFallback] = useState<NotifyFallback>(null)
  useEffect(() => {
    let stale = false
    fetchNotifyFallback(me).then(
      (f) => !stale && setFallback(f),
      (e) => console.error('notify fallback load failed', e),
    )
    return () => {
      stale = true
    }
  }, [me, closes])
  return beforeOpen && fallback === 'banner' ? <ContactBanner me={me} onChange={setFallback} /> : null
}
