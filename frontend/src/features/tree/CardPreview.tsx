import { cardTemplate } from './card'

export function CardPreview({ template, letter, flipped }: { template: string; letter: string; flipped: boolean }) {
  const { emoji, label } = cardTemplate(template)
  const face = 'absolute inset-0 flex rounded-2xl border bg-white p-5 shadow-md backface-hidden'
  return (
    <div className="perspective-distant mx-auto aspect-[4/3] w-full max-w-xs">
      <div
        className={`relative size-full transform-3d motion-safe:transition-transform motion-safe:duration-500 ${flipped ? 'rotate-y-180' : ''}`}
      >
        <div className={`${face} flex-col items-center justify-center gap-2`} aria-hidden={flipped}>
          <span className="text-6xl">{emoji}</span>
          <span className="text-sm text-gray-600">{label}</span>
        </div>
        <div className={`${face} rotate-y-180 overflow-y-auto`} aria-hidden={!flipped}>
          <p className={`w-full whitespace-pre-wrap break-words text-sm ${letter.trim() ? '' : 'text-gray-400'}`}>
            {letter.trim() || '아직 편지를 쓰지 않았어요'}
          </p>
        </div>
      </div>
    </div>
  )
}
