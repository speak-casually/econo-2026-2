import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { youtubeThumbnail } from './gift'
import { loadLetterFonts } from './letterFonts'
import { fontFamily, paperOf, type LetterFont, type LetterPaper, type PhotoFrame } from './layout'

// The things that lie in a box, drawn small as they sit in the tray. The same pieces draw them in the opening
// screen, so a gift opens looking as it was packed. Sizes are in px and do not follow the screen.

// A sheet of letter paper at full size: lined or patterned, with a drawing over it. The text is its children, a
// paragraph to read or a textarea to write in.
export function LetterPage({
  paper,
  drawingUrl,
  children,
  className = '',
  style,
}: {
  paper: LetterPaper
  drawingUrl?: string | null
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  useEffect(loadLetterFonts, [])
  return (
    <div className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg ${className}`} style={{ background: paperOf(paper).background, ...style }}>
      {children}
      {drawingUrl && <img src={drawingUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full" />}
    </div>
  )
}

// The text's own metrics, shared by the paragraph and the textarea so what is typed is what is read. 30px lines
// match the ruled paper.
export const LETTER_TEXT = 'px-[22px] py-7 leading-[30px] text-accent'

export function LetterArt({ paper, font, text, drawingUrl }: { paper: LetterPaper; font: LetterFont; text: string; drawingUrl?: string | null }) {
  useEffect(loadLetterFonts, [])
  return (
    <div
      className="relative h-20 w-16 overflow-hidden rounded-[4px] p-1.5 text-[9px] leading-[1.3] text-accent"
      style={{ background: paperOf(paper).background, fontFamily: fontFamily(font) }}
    >
      {Array.from(text).slice(0, 60).join('')}
      {drawingUrl && <img src={drawingUrl} alt="" draggable={false} className="absolute inset-0 size-full" />}
    </div>
  )
}

const PLACEHOLDER = ['bg-gift-pink', 'bg-sky-100', 'bg-gift-cream', 'bg-gift-mint']

function Shot({ url, i }: { url: string | null | undefined; i: number }) {
  return url ? (
    <img src={url} alt="" draggable={false} className="block size-full object-cover" />
  ) : (
    <div className={`size-full ${PLACEHOLDER[i % PLACEHOLDER.length]}`} />
  )
}

// urls[i] is null while a photo has no preview (signing failed), and shorter than the frame holds when fewer
// photos were put in; the empty places show color.
export function PhotoArt({ frame, urls }: { frame: PhotoFrame; urls: readonly (string | null | undefined)[] }) {
  if (frame === 'four')
    return (
      <div className="grid w-[42px] gap-[3px] bg-[#222] p-1" style={{ gridTemplateRows: 'repeat(4, 28px)' }}>
        {[0, 1, 2, 3].map((i) => (
          <Shot key={i} url={urls[i]} i={i} />
        ))}
      </div>
    )
  if (frame === 'pola')
    return (
      <div className="rounded-[2px] bg-white px-[5px] pt-[5px] pb-4">
        <div className="size-14">
          <Shot url={urls[0]} i={0} />
        </div>
      </div>
    )
  return (
    <div className="h-[50px] w-[66px] overflow-hidden rounded-[4px]">
      <Shot url={urls[0]} i={0} />
    </div>
  )
}

// An LP: the video's picture in the label, ringed in the color the sender chose.
export function RecordArt({ color, title, videoId }: { color: string; title: string; videoId: string | null }) {
  return (
    <div className="grid size-[78px] place-items-center rounded-full" style={{ background: 'repeating-radial-gradient(circle,#1b1b1b 0 2px,#2a2a2a 2px 4px)' }}>
      <div
        className="grid size-8 place-items-center overflow-hidden rounded-full border-[3px] text-center text-[8px] leading-tight text-accent"
        style={{ background: color, borderColor: color }}
      >
        {videoId ? <img src={youtubeThumbnail(videoId)} alt="" draggable={false} className="size-full object-cover" /> : Array.from(title).slice(0, 6).join('')}
      </div>
    </div>
  )
}
