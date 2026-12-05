import { CAROL_TRACKS, useCarol } from './carol'

export function CarolButton() {
  const { on, playing, toggle } = useCarol()
  // Same footprint as the button, so the header does not shift before songs exist.
  if (CAROL_TRACKS.length === 0) return <span className="size-8" />
  return (
    <button
      type="button"
      onClick={toggle}
      data-carol
      aria-label="배경 캐롤"
      aria-pressed={on}
      className={`size-8 text-xl ${on ? '' : 'opacity-40 grayscale'} ${playing ? 'motion-safe:animate-wiggle' : ''}`}
    >
      🔔
    </button>
  )
}
