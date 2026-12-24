import type { ReactNode } from 'react'
import { Icon } from '../../design/Svg'
import type { IconName } from '../../design/art'

// A screen that replaces its form or map once something is closed or missing (마감, 없는 링크, 멤버 아님 ...).
// children is the one way out: a link or a retry button.
export function StopView({ title, text, icon = 'lock', children }: { title: string; text?: string; icon?: IconName; children?: ReactNode }) {
  return (
    <div className="pad" style={{ minHeight: '70%', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 12, textAlign: 'center' }}>
      <span
        style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgb(var(--lift) / .06)', color: 'var(--accent)' }}
      >
        <Icon name={icon} style={{ width: 22, display: 'block' }} />
      </span>
      <div className="hand" style={{ fontSize: 28 }}>
        {title}
      </div>
      {text && (
        <p className="muted" style={{ margin: 0, maxWidth: 280, wordBreak: 'keep-all' }}>
          {text}
        </p>
      )}
      {children}
    </div>
  )
}

// Spread onto the link or button that is the way out.
export const STOP_ACTION = { className: 'btn primary', style: { marginTop: 6, padding: '0 22px' } } as const

export const Loading = ({ children }: { children: string }) => (
  <p className="pad muted" style={{ textAlign: 'center', paddingBlock: 64 }}>
    {children}
  </p>
)
