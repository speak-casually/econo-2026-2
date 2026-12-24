import { TOSS } from '../../lib/toss'
import { Icon } from '../../design/Svg'
import { toast } from '../../design/toast'
import { CAROL_TRACKS, useCarol } from './carol'

// The bell in the app bar. It rings while a carol is playing.
export function CarolButton() {
  const { on, playing, toggle } = useCarol()
  if (TOSS) return null
  // Same footprint as the bell, so the app bar keeps its height before songs exist.
  if (CAROL_TRACKS.length === 0) return <span className="iconbtn invisible" />
  return (
    <button
      type="button"
      onClick={() => {
        toggle()
        toast(on ? '캐롤을 껐어요' : '캐롤을 틀었어요')
      }}
      data-carol
      aria-label="배경 캐롤"
      aria-pressed={on}
      title="배경 캐롤"
      className={playing ? 'iconbtn carol ringing' : 'iconbtn carol'}
    >
      <Icon name="bell" />
    </button>
  )
}
