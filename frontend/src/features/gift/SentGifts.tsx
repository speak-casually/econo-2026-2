import { formatKstDay } from '../../lib/kst'
import { Avatar } from '../tree/Avatar'
import { giftFaceUrl, type SentGift } from './api'
import { GiftBoxArt } from './GiftBoxArt'

const receiver = (g: SentGift) =>
  g.recipient ? `${g.recipient.nickname}님에게` : g.drawn ? '받을 친구가 없어 전달되지 않았어요' : '그룹에 들어가면 받을 친구가 정해져요'

function Row({ gift: g }: { gift: SentGift }) {
  return (
    <li className="listrow" style={{ alignItems: 'flex-start' }}>
      <div aria-hidden="true" style={{ flex: 'none' }}>
        <GiftBoxArt boxColor={g.boxColor} ribbonColor={g.ribbonColor} stickers={g.stickers} art={g.face ? giftFaceUrl(g.face) : ''} size={44} />
      </div>
      <div className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <div className="row" style={{ gap: 6 }}>
          {g.recipient && (
            <span className="avatar" aria-hidden="true" style={{ width: 22, height: 22, fontSize: 11, overflow: 'hidden', flex: 'none' }}>
              <Avatar author={g.recipient} />
            </span>
          )}
          <span>{receiver(g)}</span>
        </div>
        <div className="muted small">
          {g.groupName} · {formatKstDay(g.openAt)}
          {g.kind === 'manito' && ' · 🎁 마니또'}
        </div>
        {g.reply !== null && (
          <div style={{ marginTop: 6, lineHeight: 1.5, color: 'var(--accent)' }}>
            “{g.reply}”
          </div>
        )}
      </div>
    </li>
  )
}

const LIST = { listStyle: 'none', margin: 0, padding: 0 } as const

// F9-08, once gifts are open: the thank-you lines that came back for the boxes I sent. A full group can mean 99
// sent boxes, so the ones with no reply stay folded. gifts is null when they could not be loaded.
export function SentGifts({ gifts }: { gifts: SentGift[] | null }) {
  if (!gifts)
    return (
      <section className="panel">
        <h3>보낸 선물</h3>
        <p className="muted small" role="alert" style={{ margin: 0 }}>
          보낸 선물을 불러오지 못했어요. 잠시 후 다시 들어와 주세요
        </p>
      </section>
    )
  if (gifts.length === 0) return null
  const replied = gifts.filter((g) => g.reply !== null)
  const waiting = gifts.filter((g) => g.reply === null)
  return (
    <section className="panel" style={{ paddingBottom: 4 }}>
      <h3 className="row between">
        <span>보낸 선물</span>
        <span className="tnum">받은 답장 {replied.length}</span>
      </h3>
      {replied.length > 0 ? (
        <ul style={LIST}>
          {replied.map((g) => (
            <Row key={g.id} gift={g} />
          ))}
        </ul>
      ) : (
        <p className="muted small" style={{ margin: '0 0 10px' }}>
          아직 받은 답장이 없어요
        </p>
      )}
      {waiting.length > 0 && (
        <details style={{ borderTop: '1px solid var(--line)' }}>
          <summary className="muted small" style={{ padding: '14px 2px', cursor: 'pointer' }}>
            답장이 없는 선물 {waiting.length}개
          </summary>
          <ul style={LIST}>
            {waiting.map((g) => (
              <Row key={g.id} gift={g} />
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
