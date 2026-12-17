import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import carolCredits from '../../public/carols/CREDITS.md?raw'
import { forest, type IconName } from '../design/art'
import { Art, Icon, Snow } from '../design/Svg'
import { Sheet } from '../design/ui'
import { PrivacyNotice } from '../features/profile/ProfileFields'
import { parseCarolCredits } from './carolCredits'

const HERO_SHADOW = '0 2px 18px rgb(0 0 0 / .6)'

// The snowy forest band across the top of the login and 404 screens; children sit over it, centred.
export function SceneHeader({ height, children }: { height: number; children: ReactNode }) {
  const trees = useMemo(
    () =>
      forest({
        seed: 88,
        W: 390,
        G: height - 30,
        rows: [
          ['far', 10, Math.min(110, height * 0.3)],
          ['mid', 7, Math.min(140, height * 0.38)],
          ['near', 3, Math.min(170, height * 0.46)],
        ],
      }),
    [height],
  )
  return (
    <section className="treehero" style={{ height }}>
      <Snow density={1.1} />
      <svg
        className="treesvg"
        viewBox={`0 0 390 ${height}`}
        preserveAspectRatio="xMidYMax slice"
        style={{ position: 'absolute', inset: 0, height: '100%' }}
        aria-hidden="true"
      >
        <Art html={trees} />
      </svg>
      <div
        className="herotext"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: Math.round(height * 0.12),
          textAlign: 'center',
          zIndex: 3,
          textShadow: '0 2px 14px rgb(5 9 18 / .9)',
        }}
      >
        {children}
      </div>
    </section>
  )
}

// A screen that replaces its content once something is closed, not open yet or failed to load. children is the
// one way out: a link or a retry button.
// ponytail: features/group/StopView.tsx draws the same thing and is still changing; fold the two into one after the port.
export function StopView({ title, text, icon = 'lock', children }: { title: string; text?: string; icon?: IconName; children: ReactNode }) {
  return (
    <div className="pad" style={{ minHeight: '70%', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 12, textAlign: 'center' }}>
      <span style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgb(255 255 255 / .06)', color: 'var(--accent)' }}>
        <Icon name={icon} width={22} height={22} />
      </span>
      <h2 className="hand" style={{ fontSize: 28, margin: 0 }}>
        {title}
      </h2>
      {text && (
        <p className="muted" style={{ margin: 0, maxWidth: 280 }}>
          {text}
        </p>
      )}
      <div style={{ marginTop: 6 }}>{children}</div>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="desk deskstand">
      <SceneHeader height={360}>
        <div className="hand" style={{ fontSize: 72, lineHeight: 1, color: 'var(--snow)', textShadow: HERO_SHADOW }}>
          404
        </div>
        <h1 className="hand" style={{ fontSize: 26, color: 'var(--accent)', margin: '6px 0 0' }}>
          페이지를 찾을 수 없어요
        </h1>
      </SceneHeader>
      <div className="pad stack" style={{ textAlign: 'center', paddingTop: 22 }}>
        <p className="muted" style={{ margin: 0 }}>
          찾는 페이지가 눈 속에 묻혔나 봐요
        </p>
        <Link className="btn primary block flex" to="/">
          홈으로
        </Link>
      </div>
    </div>
  )
}

const CAROLS = parseCarolCredits(carolCredits)

// The 캐롤 출처 link on the my page (FE-14). The list is public/carols/CREDITS.md, bundled as text.
export function CarolCreditsPage() {
  const [privacy, setPrivacy] = useState(false)
  return (
    <div className="pad stack">
      <div className="pen" style={{ fontSize: 24 }}>
        눈 오는 밤을 채워 준 캐롤들
      </div>
      <div className="panel" style={{ padding: '4px 14px' }}>
        {CAROLS.length === 0 && (
          <div className="listrow">
            <span className="grow muted">아직 정해진 곡이 없어요</span>
          </div>
        )}
        {CAROLS.map((c) => (
          <div className="listrow" key={c.url + c.title}>
            <Icon name="music" />
            <div className="grow">
              <div>{c.title}</div>
              <div className="muted small" style={{ overflowWrap: 'anywhere' }}>
                {c.artist} · {c.url}
              </div>
            </div>
            <span className={c.license.startsWith('CC BY') ? 'chip gold' : 'chip'}>{c.license}</span>
          </div>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        CC BY 곡은 작가와 출처를 함께 적어요
      </p>
      <div className="panel" style={{ padding: '4px 14px' }}>
        <button type="button" className="listrow" onClick={() => setPrivacy(true)}>
          <span className="grow">개인정보 수집·이용 안내</span>
          <Icon name="right" />
        </button>
      </div>
      {privacy && (
        <Sheet aria-labelledby="privacy-title" onClose={() => setPrivacy(false)}>
          <h2 className="hand" id="privacy-title">
            개인정보 수집·이용 안내
          </h2>
          <div style={{ color: 'var(--ink-2)' }}>
            <PrivacyNotice />
          </div>
          <form method="dialog">
            <button type="submit" className="btn block" style={{ marginTop: 14 }}>
              닫기
            </button>
          </form>
        </Sheet>
      )}
    </div>
  )
}
