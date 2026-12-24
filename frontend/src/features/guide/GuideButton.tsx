import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../../auth/auth'
import { Art, Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { TOSS } from '../../lib/toss'
import { fetchAppConfig } from '../../lib/time'
import { useContactCheckedFor } from '../notify/notify'
import { guideSeen, guideSteps, markGuideSeen } from './steps'

// The ? in the app bar and the step-by-step guide it opens. The sheet is kept, like the intro sheet, so its fonts and
// drawings are laid out before the tap. The guide also opens by itself the first time each signed-in account sees home on this device.
export function GuideButton() {
  const sheet = useRef<HTMLDialogElement>(null)
  // undefined while app_config loads, null when it failed.
  const [openAt, setOpenAt] = useState<Date | null | undefined>(undefined)
  const [step, setStep] = useState(0)
  const { pathname } = useLocation()
  // A profile, not just a session: someone still in sign-up has none and is not shown it yet.
  const userId = useAuth().profile?.id
  // The account it opened for this page load, so it shows once even when storage throws.
  const autoOpened = useRef<string | null>(null)
  // The locked contact sheet comes first: it draws nothing while it loads, so an open dialog alone cannot tell.
  const contactChecked = useContactCheckedFor() === userId
  useEffect(() => {
    fetchAppConfig().then(
      (config) => setOpenAt(config.openAt),
      (e) => {
        console.error('app config load failed', e)
        setOpenAt(null)
      },
    )
  }, [])
  // Wait for app_config so the first step's text already has the open time.
  useEffect(() => {
    // Toss does not allow a sheet that opens by itself on entry; there the guide is only behind the ? button.
    if (TOSS || !userId || !contactChecked || pathname !== '/' || openAt === undefined || autoOpened.current === userId || guideSeen(userId)) return
    const open = () => {
      // Opened with ? meanwhile: that was the first look, so it must not open again when closed.
      const already = sheet.current?.open
      if (!already && document.querySelector('dialog[open]')) return false
      autoOpened.current = userId
      markGuideSeen(userId)
      if (!already) {
        setStep(0)
        sheet.current?.showModal()
      }
      return true
    }
    if (open()) return
    // Another overlay is up (the locked contact sheet): wait for it to close, so the guide never covers it.
    const watch = new MutationObserver(() => open() && watch.disconnect())
    watch.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] })
    return () => watch.disconnect()
  }, [userId, contactChecked, pathname, openAt])

  const steps = guideSteps(openAt ?? null)
  const last = steps.length - 1
  const go = (next: number) => setStep(Math.max(0, Math.min(last, next)))
  const swipeFrom = useRef<number | null>(null)

  return (
    <>
      <button
        type="button"
        className="iconbtn"
        aria-label="이용 가이드"
        title="이용 가이드"
        onClick={() => {
          if (userId) markGuideSeen(userId)
          setStep(0)
          sheet.current?.showModal()
        }}
      >
        <Icon name="help" />
      </button>
      <Sheet aria-label="Eveday 이용 가이드" keptRef={sheet}>
        <div
          className="guide"
          onPointerDown={(e) => (swipeFrom.current = e.clientX)}
          onPointerUp={(e) => {
            const from = swipeFrom.current
            swipeFrom.current = null
            if (from === null || Math.abs(e.clientX - from) < 48) return
            go(step + (e.clientX < from ? 1 : -1))
          }}
        >
          <form method="dialog" className="sheetclose">
            <button type="submit" aria-label="닫기" className="iconbtn">
              <Icon name="close" />
            </button>
          </form>
          {steps.map((s, i) => (
            <section key={s.title.join()} className="guide-step" hidden={i !== step} aria-label={`${i + 1} / ${steps.length}`}>
              <div className="guide-copy">
                <p className="guide-count">
                  {i + 1} / {steps.length}
                </p>
                <h2 className="hand">
                  {s.title[0]}
                  <br />
                  {s.title[1]}
                </h2>
                <p className="guide-text">{s.text}</p>
              </div>
              <div className="guide-art">
                <Art html={s.art} />
              </div>
            </section>
          ))}
          <div className="guide-dots">
            {steps.map((s, i) => (
              <button key={s.title.join()} type="button" aria-label={`${i + 1}단계`} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)} />
            ))}
          </div>
          <div className="guide-nav">
            <button type="button" className="btn" onClick={() => go(step - 1)} disabled={step === 0}>
              이전
            </button>
            {step < last ? (
              <button type="button" className="btn primary" onClick={() => go(step + 1)}>
                다음
              </button>
            ) : (
              <form method="dialog">
                <button type="submit" className="btn primary">
                  알겠어요
                </button>
              </form>
            )}
          </div>
        </div>
      </Sheet>
    </>
  )
}
