import { useCallback, useEffect, useState } from 'react'
import { useAppBarTitle, useNotFoundChrome } from '../app/chrome'
import { NotFound } from '../app/pages'
import { useAuth } from '../auth/auth'
import { AuthPending } from '../auth/AuthPending'
import { RequireProfile } from '../auth/guards'
import { Icon } from '../design/Svg'
import { toast } from '../design/toast'
import { Modal } from '../design/ui'
import {
  adminFailureMessage,
  fetchAdminData,
  formatRate,
  ratePercent,
  resetProfile,
  setCardHidden,
  setCommentHidden,
  setGiftHidden,
  type AdminData,
  type GroupStatus,
  type Metric,
  type ReportRow,
} from '../features/admin/admin'
import { Inquiries } from '../features/admin/Inquiries'
import { formatKst } from '../lib/time'

// FE-17. The role here only decides what to draw; every admin function checks it again on the server. The route is
// public so a signed-out visitor gets the 404 instead of a login that reveals the screen exists.
export function AdminPage() {
  const { session, loading, error } = useAuth()
  if (loading || error) return <NoSuchPage pending />
  return session?.user.app_metadata.role === 'admin' ? (
    <RequireProfile>
      <AdminBoard />
    </RequireProfile>
  ) : (
    <NoSuchPage />
  )
}

// Anyone else gets the 404 screen with the 404's bare app bar, and no admin request is made. Until the session is
// known it waits under that same bar.
function NoSuchPage({ pending = false }: { pending?: boolean }) {
  useNotFoundChrome()
  useAppBarTitle('')
  return pending ? <AuthPending /> : <NotFound />
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: AdminData; at: Date }

type Tab = 'reports' | 'inquiries' | 'groups' | 'metrics'

function AdminBoard() {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [tab, setTab] = useState<Tab>('reports')
  const [busy, setBusy] = useState(false)
  const [resetting, setResetting] = useState<ReportRow | null>(null)

  // Resolves to whether the read worked.
  const reload = useCallback(
    () =>
      fetchAdminData().then(
        (data) => {
          setLoad({ status: 'ready', data, at: new Date() })
          return true
        },
        (e: unknown) => {
          console.error('admin load failed', e)
          setLoad({ status: 'error', message: adminFailureMessage(e) })
          return false
        },
      ),
    [],
  )

  useEffect(() => {
    void reload()
  }, [reload])

  async function refresh() {
    setBusy(true)
    if (await reload()) toast('새로 불러왔어요')
    setBusy(false)
  }

  // The list is read again after every action, so a row shows what the server now holds.
  async function act(run: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await run()
      toast(done)
    } catch (e) {
      console.error('admin action failed', e)
      toast(adminFailureMessage(e))
    }
    await reload()
    setBusy(false)
  }

  const data = load.status === 'ready' ? load.data : null
  const pending = data?.reports.filter((r) => !r.hidden).length
  const waiting = data?.inquiries.filter((t) => t.waiting).length
  const tabs: [Tab, string][] = [
    ['reports', pending === undefined ? '신고' : `신고 ${pending}`],
    ['inquiries', waiting === undefined ? '문의' : `문의 ${waiting}`],
    ['groups', '현황'],
    ['metrics', '지표'],
  ]

  return (
    <div className="pad deskwide adminpage">
      <h2 className="hand" style={{ fontSize: 26, margin: '0 0 10px' }}>
        운영 현황
      </h2>
      <div className="row between" style={{ marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
        <div className="seg" role="group" aria-label="관리" style={{ minWidth: 280 }}>
          {tabs.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8 }}>
          {load.status === 'ready' && <span className="chip tnum">{formatKst(load.at)} 기준</span>}
          <button type="button" className="btn sm" onClick={refresh} disabled={busy || load.status === 'loading'}>
            새로고침
          </button>
        </div>
      </div>

      {load.status === 'loading' && (
        <p className="muted" role="status">
          불러오는 중…
        </p>
      )}
      {load.status === 'error' && (
        <div className="notice warn" role="alert">
          <Icon name="info" />
          <span>{load.message}</span>
        </div>
      )}
      {data && tab === 'reports' && (
        <Reports
          rows={data.reports}
          busy={busy}
          onHide={(r, hidden) => {
            const hide = { card: setCardHidden, comment: setCommentHidden, gift: setGiftHidden, profile: null }[r.target]
            if (hide) void act(() => hide(r.id, hidden), hidden ? '숨겼어요' : '숨김을 풀었어요')
          }}
          onReset={setResetting}
        />
      )}
      {data && tab === 'inquiries' && <Inquiries rows={data.inquiries} onChanged={() => void reload()} />}
      {data && tab === 'groups' && <Groups rows={data.groups} />}
      {data && tab === 'metrics' && <Metrics rows={data.metrics} />}

      {resetting && (
        <Modal aria-labelledby="reset-title" onClose={() => setResetting(null)}>
          <h2 className="hand" id="reset-title">
            프로필 초기화
          </h2>
          <p className="muted">사진을 지우고 닉네임을 '숨김 사용자'로 바꿔요</p>
          <div className="row" style={{ marginTop: 14 }}>
            <form method="dialog" className="contents">
              <button type="submit" className="btn block">
                취소
              </button>
            </form>
            <button
              type="button"
              className="btn primary block"
              onClick={() => {
                setResetting(null)
                void act(() => resetProfile(resetting.id), '프로필을 초기화했어요')
              }}
            >
              초기화
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

const TARGET_LABEL: Record<ReportRow['target'], string> = { card: '카드', comment: '댓글', profile: '프로필', gift: '선물' }

// What a gift holds is for its recipient alone, so a gift report names the box and never shows what is in it.
function previewOf(r: ReportRow): string {
  if (r.target === 'gift') return `받은 사람이 신고한 상자 · ${r.id.slice(0, 8)}`
  if (r.preview === null) return `지워진 ${TARGET_LABEL[r.target]}`
  return r.target === 'profile' ? `닉네임: ${r.preview}` : r.preview
}

const NOWRAP = { whiteSpace: 'nowrap' } as const

function Reports({
  rows,
  busy,
  onHide,
  onReset,
}: {
  rows: ReportRow[]
  busy: boolean
  onHide(row: ReportRow, hidden: boolean): void
  onReset(row: ReportRow): void
}) {
  return (
    <div className="panel">
      <h3>신고</h3>
      <div style={{ overflowX: 'auto' }}>
        <table className="tbl">
          <thead>
            <tr>
              {/* First, so a phone shows the button without scrolling the table sideways. */}
              <th />
              <th>종류</th>
              <th>대상</th>
              <th className="num">신고</th>
              <th>사유별</th>
              <th>마지막 신고</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  들어온 신고가 없어요
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const preview = previewOf(r)
              return (
                <tr key={`${r.target}:${r.id}`} className={r.hidden ? 'dim' : undefined}>
                  <td style={NOWRAP}>
                    {r.target !== 'profile' && (
                      <button type="button" className="btn sm" disabled={busy} onClick={() => onHide(r, !r.hidden)}>
                        {r.hidden ? '숨김 해제' : '숨기기'}
                      </button>
                    )}
                    {r.target === 'profile' &&
                      (r.hidden ? (
                        <span className="chip">초기화함</span>
                      ) : (
                        <button type="button" className="btn sm" disabled={busy} onClick={() => onReset(r)}>
                          프로필 초기화
                        </button>
                      ))}
                  </td>
                  <td style={NOWRAP}>{TARGET_LABEL[r.target]}</td>
                  <td style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={preview}>
                    {preview}
                  </td>
                  <td className="num">
                    <span className={`chip tnum${!r.hidden && r.count >= 2 ? ' warn' : ''}`}>{r.count}</span>
                  </td>
                  <td className="small" style={NOWRAP}>
                    {r.reasons.map((reason, i) => (
                      <span key={reason.label}>
                        {i > 0 && ' · '}
                        {reason.label} <b className="tnum">{reason.count}</b>
                      </span>
                    ))}
                  </td>
                  <td className="small tnum" style={NOWRAP}>
                    {formatKst(r.lastAt)}
                  </td>
                  <td style={NOWRAP}>
                    {r.hidden ? (
                      <span className="chip">{r.target === 'profile' ? '초기화됨' : '숨김'}</span>
                    ) : r.target === 'gift' ? (
                      <span className="chip">받은 사람만</span>
                    ) : (
                      <span className="chip warn">공개 중</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Groups({ rows }: { rows: GroupStatus[] }) {
  return (
    <div className="panel">
      <h3>그룹 현황</h3>
      <div style={{ overflowX: 'auto' }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>그룹</th>
              <th className="num">멤버</th>
              <th className="num">상자</th>
              <th className="num">마니또</th>
              <th>추첨</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  아직 그룹이 없어요
                </td>
              </tr>
            )}
            {rows.map((g) => (
              <tr key={g.id}>
                <td>{g.name}</td>
                <td className="num">{g.members}</td>
                <td className="num">{g.boxes}</td>
                <td className="num">{g.manitos}</td>
                <td className="small tnum">
                  {g.drawnAt ? (
                    <span className="chip ok">
                      <Icon name="check" width={12} height={12} />
                      {formatKst(g.drawnAt)}
                    </span>
                  ) : (
                    <span className="chip">미추첨</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Metrics({ rows }: { rows: Metric[] }) {
  return (
    <div className="panel">
      <h3>지표</h3>
      <table className="tbl">
        <thead>
          <tr>
            <th>지표</th>
            <th className="num">비율 (분자/분모)</th>
            <th style={{ width: '30%' }} />
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => {
            const percent = ratePercent(m.numerator, m.denominator)
            return (
              <tr key={m.label}>
                <td>{m.label}</td>
                <td className="num tnum">{formatRate(m.numerator, m.denominator)}</td>
                <td>
                  <div className="bullet">{percent !== null && <i style={{ width: `${Math.min(percent, 100)}%` }} />}</div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="muted small" style={{ margin: '8px 0 0' }}>
        그룹 지표는 일반 그룹과 마니또 그룹을 나눠 셉니다
      </p>
    </div>
  )
}
