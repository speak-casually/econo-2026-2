// The invitation's envelope, drawn 360 wide; the letter stands between its back and its front.
const NAVY = '#33506e', DEEP = '#263d56', LINING = '#d6a03a', LINE = '#d9b46a'

const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-6" rx="4.4" ry="5.6" transform="rotate(${a})"/>`).join('')
const bloom = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle r="15"/>${petals}<circle r="2"/></g>`
const PATTERN = `<pattern id="env-bloom" width="52" height="52" patternUnits="userSpaceOnUse"><g fill="none" stroke="${LINE}" stroke-width="1.1">${bloom(13, 13)}${bloom(39, 39)}</g></pattern>`

const flap = (d: string, fill: string, bloomed: number) =>
  `<path d="${d}" fill="${fill}"/><path d="${d}" fill="url(#env-bloom)" opacity="${bloomed}"/><path d="${d}" fill="none" stroke="${LINE}" stroke-opacity=".55" stroke-width="1.2"/>`

export const envelopeBack = `<svg viewBox="0 0 360 208"><path d="M4 0H356V204H4Z" fill="${LINING}"/></svg>`

export const envelopeFront = `<svg viewBox="0 0 360 208"><defs>${PATTERN}</defs>${flap('M4 0L184 112L4 204Z', NAVY, 0.3)}${flap('M356 0L176 112L356 204Z', NAVY, 0.3)}${flap('M4 204L168 98Q180 91 192 98L356 204Z', DEEP, 0.18)}</svg>`

// The lid hangs from the top edge over the front, and swings up behind the letter.
export const envelopeLid = `<svg viewBox="0 0 360 122">${flap('M4 0H356L192 113Q180 121 168 113Z', DEEP, 0.18)}</svg>`

const INK = '#2f2924'

export const crane = `<svg viewBox="0 0 124 78"><g stroke-linecap="round" stroke-linejoin="round" stroke="${INK}" stroke-width="1.6">
<path d="M26 50L4 57M27 53L8 62" fill="none" stroke-width="2"/>
<path d="M54 42Q60 24 48 3Q70 12 69 40Z" fill="#fffdf7"/>
<path d="M24 50Q40 38 60 38Q74 38 78 40Q68 55 46 56Q32 56 24 50Z" fill="#fffdf7"/>
<path d="M44 45Q41 22 12 6Q19 24 36 47Z" fill="#fffdf7"/>
<path d="M12 6Q19 24 36 47L31 46Q14 28 12 6ZM48 3Q60 14 60 26Q66 14 48 3Z" fill="${INK}"/>
<path d="M74 42Q88 40 104 29" fill="none" stroke-width="4.6"/><path d="M107 27L121 25L108 30Z" fill="#d6a03a" stroke-width="1"/></g>
<circle cx="105" cy="25.6" r="3" fill="#b3392d"/></svg>`
