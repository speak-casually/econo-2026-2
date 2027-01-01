import { Icon } from '../../design/Svg'
import { useTurnOnPush } from './tossPush'

// Asks a member to be told when the gifts open. Toss shows its own consent sheet next.
export function PushBanner({ onDone }: { onDone(): void }) {
  const { turnOn, pending } = useTurnOnPush(onDone)
  return (
    <div className="notice" role="status">
      <Icon name="bell" />
      <div className="grow stack" style={{ gap: 8 }}>
        <span>선물이 열리면 알려드릴까요?</span>
        <button type="button" onClick={turnOn} disabled={pending} className="btn sm">
          {pending ? '켜는 중…' : '알림 받기'}
        </button>
      </div>
    </div>
  )
}
