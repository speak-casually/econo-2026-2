import { useEffect, useRef, useState } from 'react'
import { OCCASION } from '../lib/occasion'
import type { IconName } from '../design/art'
import { Icon } from '../design/Svg'
import { Sheet } from '../design/ui'
import { fetchAppConfig, formatKst } from '../lib/time'

const PARTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'group', title: '그룹', text: '초대받은 친구끼리만 보는 공간이에요. 친구마다 집이 하나씩 있어요.' },
  { icon: 'cards', title: '트리의 카드', text: `친구 집 트리에 거는 ${OCCASION.letters}예요. 같은 그룹 친구들은 걸자마자 읽을 수 있어요. 집마다 한 장씩 걸 수 있어요.` },
  { icon: 'gift', title: '선물 상자', text: '편지·사진·노래를 담아 친구에게 보내는 선물이에요. 그룹에서 친구 집을 누르면 만들 수 있어요.' },
  { icon: 'me', title: '마니또 선물', text: '받을 사람은 마감 뒤 추첨으로 정해져요. 선물을 열면 누가 보냈는지 알 수 있어요.' },
]

// "Eveday가 처음인가요?" and the sheet it opens. It never opens by itself, so it stays out of the way of regulars.
// The sheet is kept: built on the tap, it made a phone wait for its fonts and text layout.
export function IntroButton() {
  const sheet = useRef<HTMLDialogElement>(null)
  // Left out when app_config cannot be read: the open time never comes from the code.
  const [openAt, setOpenAt] = useState<Date | null>(null)
  useEffect(() => {
    fetchAppConfig().then(
      (config) => setOpenAt(config.openAt),
      (e) => console.error('app config load failed', e),
    )
  }, [])

  const parts = openAt
    ? [...PARTS, { icon: 'cal' as const, title: formatKst(openAt), text: '모든 선물이 함께 열려요. 그 전에는 누가 보냈는지, 무엇이 들었는지 볼 수 없어요.' }]
    : PARTS
  return (
    <>
      <button type="button" className="introlink" onClick={() => sheet.current?.showModal()}>
        <Icon name="info" />
        Eveday가 처음인가요?
      </button>
      <Sheet aria-labelledby="intro-title" keptRef={sheet}>
        <h2 id="intro-title" className="hand">
          Eveday는 이런 곳이에요
        </h2>
        <ul className="intro">
          {parts.map((p) => (
            <li key={p.title}>
              <Icon name={p.icon} />
              <div>
                <b>{p.title}</b>
                <p>{p.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <form method="dialog">
          <button type="submit" className="btn primary block">
            알겠어요
          </button>
        </form>
      </Sheet>
    </>
  )
}
