import { useEffect, useRef, useState } from 'react'
import { Art, Icon } from '../../design/Svg'
import { Sheet } from '../../design/ui'
import { fetchAppConfig } from '../../lib/time'
import { guideSteps } from './steps'

// The ? in the app bar and the step-by-step guide it opens. The sheet is kept, like the intro sheet, so its fonts and
// drawings are laid out before the tap.
export function GuideButton() {
  const sheet = useRef<HTMLDialogElement>(null)
  const [openAt, setOpenAt] = useState<Date | null>(null)
  const [step, setStep] = useState(0)
  useEffect(() => {
    fetchAppConfig().then(
      (config) => setOpenAt(config.openAt),
      (e) => console.error('app config load failed', e),
    )
  }, [])

  const steps = guideSteps(openAt)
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
