import { CARD_ASPECT, cardTemplate } from './card'

export function CardPreview({ template, letter, flipped }: { template: string; letter: string; flipped: boolean }) {
  const { emoji, label, image } = cardTemplate(template)
  const face = 'absolute inset-0 flex rounded-2xl border bg-surface p-5 shadow-md backface-hidden'
  return (
    <div className={`perspective-distant mx-auto ${CARD_ASPECT} w-full max-w-xs`}>
      <div
        className={`relative size-full transform-3d motion-safe:transition-transform motion-safe:duration-500 ${flipped ? 'rotate-y-180' : ''}`}
      >
        <div className={`${face} flex-col items-center justify-center gap-2`} aria-hidden={flipped}>
          {image ? <img src={image} alt="" className="min-h-0 flex-1 object-contain" /> : <span className="text-6xl">{emoji}</span>}
          <span className="text-sm text-subtle">{label}</span>
        </div>
        <div className={`${face} rotate-y-180 overflow-y-auto`} aria-hidden={!flipped}>
          <p className={`w-full whitespace-pre-wrap break-words text-sm ${letter.trim() ? '' : 'text-faint'}`}>
            {letter.trim() || '아직 편지를 쓰지 않았어요'}
          </p>
        </div>
      </div>
    </div>
  )
}
