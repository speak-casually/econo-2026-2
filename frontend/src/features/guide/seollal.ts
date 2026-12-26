import * as base from './art'

// The Toss build's guide drawings (toss-theme.ts puts this in place of ./art): the same people, with the pouch, the pine
// and the hanok of Seollal where the box, the tree and the house stand.

const LINE = 'stroke="#f3ead7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"'
const RED = '#c8463f', GOLD = '#f2c46d'

// Every drawing is our own markup, so a part that is not found is a mistake to fix here, not to pass over.
const swap = (art: string, parts: [from: string, until: string, to: string][]): string =>
  parts.reduce((s, [from, until, to]) => {
    const at = s.indexOf(from), end = s.indexOf(until, at + from.length)
    if (at < 0 || end < 0) throw new Error(`guide art: ${from}`)
    return s.slice(0, at) + to + s.slice(end + until.length)
  }, art)

// The flat drawing in the painter's hand: ink for its cream lines, cloth in washed indigo.
const painted = (art: string, parts: [from: string, until: string, to: string][]): string =>
  swap(art, parts)
    .replaceAll('stroke="#f3ead7" stroke-width="3"', 'stroke="#2f2924" stroke-width="2.2"')
    .replaceAll('stroke="#f3ead7"', 'stroke="#2f2924"')
    .replace(/(<(?:path|rect)[^>]*fill=)"#0f1a2e"/g, '$1"#5f7488"')
    .replaceAll('#2a3350', '#4a423b')
    .replaceAll('#f3ead7', '#fbf5e7')
    .replaceAll('#c8463f', '#b3392d')
    .replaceAll('#f2c46d', '#d6a03a')
    .replaceAll('#2f6b4f', '#5d8268')
    .replace(/^(<svg[^>]*>)([^]*)<\/svg>$/, '$1<g filter="url(#crayon)">$2</g></svg>')

// Its mouth's top is at y and it is about 36 wide and 42 high at scale 1.
const pouch = (cx: number, y: number, k = 1, tail = true): string =>
  `<g transform="translate(${cx} ${y}) scale(${k})"><path d="M-6 12Q-9 6 -12 1Q-7 3 -5 -1Q-2 2 0 -2Q2 2 5 -1Q7 3 12 1Q9 6 6 12Z" fill="${RED}" ${LINE}/><path d="M-6 12Q-19 17 -18 28Q-17 40 0 40Q17 40 18 28Q19 17 6 12Z" fill="${RED}" ${LINE}/><circle cy="27" r="6" fill="${GOLD}"/><path d="M-7 12H7${tail ? 'Q15 8 14 18' : ''}" fill="none" stroke="${GOLD}" stroke-width="3.6" stroke-linecap="round"/></g>`

const cloud = (x: number, y: number, w: number): string =>
  `<path d="M${x - w} ${y}Q${x - w - 4} ${y - 14} ${x - w * 0.6} ${y - 15}Q${x - w * 0.3} ${y - 29} ${x} ${y - 23}Q${x + w * 0.35} ${y - 29} ${x + w * 0.6} ${y - 15}Q${x + w + 4} ${y - 14} ${x + w} ${y}Q${x} ${y + 7} ${x - w} ${y}Z" fill="#2f6b4f" ${LINE}/>`

export const together = painted(base.together, [['<g><rect x="136" y="122"', '</g>', pouch(150, 108)]])

export const hangCard = painted(base.hangCard, [
  ['<rect x="200" y="196" width="16"', 'fill="#c8463f"/></g>',
    `<circle cx="262" cy="58" r="19" fill="${RED}"/><path d="M200 230Q212 190 204 158T210 70L216 70Q208 120 216 158T222 230Z" fill="#8a4a35" ${LINE}/>${cloud(208, 80, 30)}${cloud(232, 122, 34)}${cloud(180, 158, 34)}${cloud(238, 196, 40)}`],
])

export const delivery = painted(base.delivery, [
  // A plain hat: a red one with a white bobble is Santa's.
  ['Q122 72 107 78 Z" fill="#c8463f"', '<circle cx="123" cy="59" r="4" fill="#f3ead7"/>', `Q122 72 107 78 Z" fill="#2f6b4f" ${LINE}/>`],
  ['<path d="M196 150', '<circle cx="254" cy="208" r="2" fill="#f2c46d"/>',
    `<rect x="196" y="156" width="76" height="70" fill="#0f1a2e" ${LINE}/><rect x="205" y="172" width="24" height="54" fill="${GOLD}" ${LINE}/><rect x="239" y="172" width="24" height="54" fill="${GOLD}" ${LINE}/><path d="M217 172V226M251 172V226M205 190H229M205 208H229M239 190H263M239 208H263" fill="none" stroke="#0f1a2e" stroke-width="2"/><path d="M178 154Q196 150 208 124H260Q272 150 290 154Q286 164 274 163Q234 156 194 163Q182 164 178 154Z" fill="#2a3350" ${LINE}/><path d="M222 126Q220 144 213 157M234 126V156M246 126Q248 144 255 157" fill="none" stroke="#f3ead7" stroke-width="2"/>`],
  ['<g><rect x="140" y="132"', '</g>', pouch(157, 118, 1.1)],
])

export const opening = painted(base.opening, [
  ['<rect x="187" y="68"', 'fill="#0f1a2e"/>', pouch(196, 56, 0.66, false)],
  ['<rect x="250" y="206"', '</g>', pouch(266, 190, 0.98)],
])
