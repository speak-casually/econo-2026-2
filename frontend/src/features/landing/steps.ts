import { delivery, opening } from '../guide/seollal'

export type LandingOverviewItem = {
  num: string
  title: string
  text: string
}

export type LandingStep = {
  id: 'village' | 'pouches' | 'house-cards' | 'opening'
  seal: '첫째' | '둘째' | '셋째' | '넷째'
  label: string
  title: string
  text: string
  highlights: readonly string[]
  art: string
}

export const SIGNING_OUT_STATE = { signingOut: true } as const

export const LANDING_HERO = {
  brand: 'Eveday',
  eyebrow: '우리끼리 여는 비밀 복주머니',
  headline: ['우리가 정한 날,', '함께 여는 복주머니'],
  subtitle: '우리가 정한 날, 함께 여는 복주머니',
  description: '집 안에서 선물과 카드를 나누며 그날을 기다려요',
  scrollLabel: '아래로 내려 사용법 보기',
  ctaLabel: '로그인하기',
} as const

export const LANDING_OVERVIEW: readonly LandingOverviewItem[] = [
  {
    num: '01',
    title: '우리끼리 정하는 개봉일',
    text: '초대받은 친구들과 비공개 마을을 만들고, 그룹장이 원하는 개봉일을 정해요.',
  },
  {
    num: '02',
    title: '개봉 전엔 비밀, 복주머니 선물',
    text: '편지·사진·기프티콘·노래를 담아 집 앞에 두고, 추첨 마니또도 준비해요.',
  },
  {
    num: '03',
    title: '기다리는 동안 집 안 카드·댓글',
    text: '친구 집에 들러 소나무에 카드를 걸어 주고, 그룹 멤버끼리 댓글로 소통해요.',
  },
]

export const LANDING_FINALE = {
  eyebrow: '준비되셨나요?',
  title: '이제 친구들과 우리만의 마을을 열어볼까요?',
  text: '로그인하고 마을을 만들거나, 친구에게 받은 초대 링크로 바로 참여해 보세요.',
  ctaLabel: '로그인하고 시작하기',
} as const

const INK = '#2f2924'
const RED = '#b3392d'
const GOLD = '#d6a03a'
const PINE = '#5d8268'
const INDIGO = '#5f7488'
const ROOF = '#4a423b'
const WOOD = '#8a4a35'
const PAPER = '#fbf5e7'
const LINE = `stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`

const hanok = (x: number, y: number, roofFill: string): string =>
  `<g transform="translate(${x} ${y})">` +
  `<rect x="14" y="34" width="76" height="68" fill="${PAPER}" ${LINE}/>` +
  `<rect x="23" y="50" width="24" height="52" fill="${GOLD}" ${LINE}/>` +
  `<rect x="57" y="50" width="24" height="52" fill="${GOLD}" ${LINE}/>` +
  `<path d="M35 50V102M69 50V102M23 68H47M23 85H47M57 68H81M57 85H81" fill="none" stroke="${INK}" stroke-width="1.6"/>` +
  `<path d="M-2 32Q16 28 28 4H76Q88 28 106 32Q102 42 90 41Q52 34 14 41Q2 42 -2 32Z" fill="${roofFill}" ${LINE}/>` +
  `<path d="M40 6Q38 23 31 35M52 6V35M64 6Q66 23 73 35" fill="none" stroke="${PAPER}" stroke-width="1.8" stroke-linecap="round"/>` +
  `</g>`

const pineCloud = (x: number, y: number, w: number): string =>
  `<path d="M${x - w} ${y}Q${x - w - 4} ${y - 13} ${x - w * 0.6} ${y - 14}Q${x - w * 0.3} ${y - 26} ${x} ${y - 21}Q${x + w * 0.35} ${y - 26} ${x + w * 0.6} ${y - 14}Q${x + w + 4} ${y - 13} ${x + w} ${y}Q${x} ${y + 6} ${x - w} ${y}Z" fill="${PINE}" ${LINE}/>`

// Two hanok houses in a private village beneath a group-chosen opening-day calendar seal.
const villageArt =
  `<svg aria-hidden="true" viewBox="0 10 300 222" xmlns="http://www.w3.org/2000/svg"><g filter="url(#crayon)">` +
  `<circle cx="250" cy="46" r="18" fill="${RED}" opacity="0.88"/>` +
  `<path d="M0 198Q78 176 154 190T300 184V230H0Z" fill="#e6d7b6"/>` +
  `<g transform="translate(114 28)">` +
  `<rect x="0" y="10" width="72" height="58" rx="8" fill="${PAPER}" ${LINE}/>` +
  `<path d="M0 24Q0 10 10 10H62Q72 10 72 24V28H0Z" fill="${RED}" ${LINE}/>` +
  `<path d="M20 4V16M52 4V16" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>` +
  `<circle cx="36" cy="48" r="11" fill="${GOLD}" ${LINE}/>` +
  `<path d="M31 48L35 52L42 44" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` +
  `</g>` +
  hanok(26, 126, ROOF) +
  hanok(170, 126, '#8a4a3e') +
  `<path d="M126 196Q150 184 174 196" fill="none" stroke="${GOLD}" stroke-width="2.4" stroke-dasharray="4 4" stroke-linecap="round"/>` +
  `<line x1="0" y1="230" x2="300" y2="230" stroke="${INK}" stroke-width="2.2"/>` +
  `</g></svg>`

// An indoor pine tree holding hanji cards beside two group comment bubbles.
const houseCardsArt =
  `<svg aria-hidden="true" viewBox="0 10 300 222" xmlns="http://www.w3.org/2000/svg"><g filter="url(#crayon)">` +
  `<rect x="20" y="32" width="110" height="84" rx="4" fill="${PAPER}" ${LINE}/>` +
  `<path d="M56 32V116M94 32V116M20 60H130M20 88H130" fill="none" stroke="${INK}" stroke-width="1.4" opacity="0.35"/>` +
  `<circle cx="106" cy="54" r="10" fill="${RED}" opacity="0.8"/>` +
  `<path d="M88 228Q98 188 92 154T96 74L104 74Q98 122 104 154T110 228Z" fill="${WOOD}" ${LINE}/>` +
  pineCloud(98, 86, 32) +
  pineCloud(122, 126, 36) +
  pineCloud(74, 158, 34) +
  pineCloud(116, 192, 40) +
  `<g transform="rotate(-7 82 118)"><rect x="70" y="102" width="22" height="28" rx="3" fill="${PAPER}" ${LINE}/><path d="M75 112H87M75 119H84" stroke="${RED}" stroke-width="2" stroke-linecap="round"/></g>` +
  `<g transform="rotate(8 122 146)"><rect x="112" y="132" width="22" height="28" rx="3" fill="${GOLD}" ${LINE}/><path d="M117 143H129M117 150H126" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></g>` +
  `<g transform="translate(166 56)">` +
  `<path d="M10 0H108Q118 0 118 10V36Q118 46 108 46H26L12 58L16 46H10Q0 46 0 36V10Q0 0 10 0Z" fill="${PAPER}" ${LINE}/>` +
  `<circle cx="18" cy="23" r="7" fill="${RED}"/>` +
  `<path d="M33 18H98M33 28H78" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>` +
  `</g>` +
  `<g transform="translate(178 130)">` +
  `<path d="M10 0H98Q108 0 108 10V36Q108 46 98 46H92L96 58L82 46H10Q0 46 0 36V10Q0 0 10 0Z" fill="${INDIGO}" ${LINE}/>` +
  `<circle cx="18" cy="23" r="7" fill="${GOLD}"/>` +
  `<path d="M33 18H88M33 28H70" stroke="${PAPER}" stroke-width="2.2" stroke-linecap="round"/>` +
  `</g>` +
  `<line x1="0" y1="230" x2="300" y2="230" stroke="${INK}" stroke-width="2.2"/>` +
  `</g></svg>`

const attachNeck = (art: string, torso: string, neck: string): string => {
  const at = art.indexOf(torso)
  if (at < 0) throw new Error(`landing art anchor missing: ${torso}`)
  return `${art.slice(0, at)}${neck}${art.slice(at)}`
}

// Reused guide illustrations lacked a neck path between head and shoulders; paint the neck behind both.
const deliveryArt = attachNeck(
  delivery,
  '<path d="M106 108',
  `<rect x="116" y="94" width="10" height="15" rx="3" fill="${PAPER}" ${LINE}/>`,
)

const openingArt = attachNeck(
  opening,
  '<path d="M128 118',
  `<rect x="144" y="103" width="12" height="15" rx="3" fill="${PAPER}" ${LINE}/>`,
)

export const LANDING_STEPS: readonly LandingStep[] = [
  {
    id: 'village',
    seal: '첫째',
    label: '마을 만들기',
    title: '그룹장이 개봉일을 직접 정해요',
    text: '친구들끼리만 모이는 비공개 마을을 만들고 초대 링크로 모여요. 다 같이 열어볼 날도 원하는 날짜로 정할 수 있어요.',
    highlights: ['비공개 초대 링크', '그룹장 개봉일 설정'],
    art: villageArt,
  },
  {
    id: 'pouches',
    seal: '둘째',
    label: '선물과 마니또',
    title: '집 앞에 비밀 선물을 놓아요',
    text: '편지·사진·기프티콘·노래를 담아 붓과 스티커로 복주머니를 꾸며 보내요. 열리는 날 추첨으로 배정되는 마니또 선물도 준비할 수 있어요.',
    highlights: ['편지·사진·기프티콘·노래', '붓·스티커 꾸미기', '추첨 마니또'],
    art: deliveryArt,
  },
  {
    id: 'house-cards',
    seal: '셋째',
    label: '집 안 소나무와 카드',
    title: '친구 집에 들러 카드를 주고받아요',
    text: '마을 안 친구의 집에 들러 소나무에 카드를 걸어 주고, 걸린 카드를 함께 보며 그룹 멤버끼리 댓글도 남길 수 있어요.',
    highlights: ['친구 집 소나무 카드', '그룹 내 댓글 소통'],
    art: houseCardsArt,
  },
  {
    id: 'opening',
    seal: '넷째',
    label: '함께 열기',
    title: '정한 개봉일에 다 같이 열어요',
    text: '개봉 전까지는 누가 보냈는지 비밀이에요. 우리가 정한 날이 오면 복주머니를 열어보고 감사 답장을 나눠요.',
    highlights: ['개봉 전 비밀 보장', '정해진 날 함께 오픈', '감사 답장'],
    art: openingArt,
  },
]
