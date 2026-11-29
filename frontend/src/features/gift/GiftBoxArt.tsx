import { giftColor, GIFT_LOOK, type GiftSticker } from './gift'

const stickerEmoji = (id: string) => GIFT_LOOK.stickers.find((s) => s.id === id)?.emoji

// The outside of a box, as wide as its parent. With onRemoveSticker each sticker is a button that peels it off;
// without it the drawing is decorative and the caller labels it. open tips the lid off.
export function GiftBoxArt({
  boxColor,
  ribbonColor,
  stickers,
  open = false,
  onRemoveSticker,
}: {
  boxColor: string
  ribbonColor: string
  stickers: GiftSticker[]
  open?: boolean
  onRemoveSticker?(index: number): void
}) {
  const box = giftColor('box', boxColor).swatch
  const ribbon = giftColor('ribbon', ribbonColor).swatch
  return (
    <div aria-hidden={!onRemoveSticker} className="@container relative aspect-square w-full">
      <div className={`absolute inset-x-1/12 top-1/3 bottom-0 rounded-md shadow-md ${box}`} />
      <div className={`absolute top-1/3 bottom-0 left-1/2 w-1/8 -translate-x-1/2 ${ribbon}`} />
      <div className={`absolute inset-0 motion-safe:transition-transform ${open ? '-translate-y-1/6 -rotate-12' : ''}`}>
        <div className={`absolute top-1/12 left-1/4 size-1/4 rounded-full shadow-sm ${ribbon}`} />
        <div className={`absolute top-1/12 right-1/4 size-1/4 rounded-full shadow-sm ${ribbon}`} />
        <div className={`absolute inset-x-0 top-1/4 h-1/6 rounded-md shadow-md brightness-110 ${box}`} />
        <div className={`absolute top-1/4 left-1/2 h-1/6 w-1/8 -translate-x-1/2 ${ribbon}`} />
      </div>
      {stickers.map((s, i) => {
        const emoji = stickerEmoji(s.id)
        if (!emoji) return null
        // Inline because each sticker sits at its own stored spot and scales with the box.
        const style = { left: `${s.x * 100}%`, top: `${s.y * 100}%`, fontSize: '12cqw' }
        const place = 'absolute -translate-x-1/2 -translate-y-1/2 leading-none'
        return onRemoveSticker ? (
          <button
            key={`${s.x},${s.y}`}
            type="button"
            aria-label={`${emoji} 스티커 떼기`}
            onClick={() => onRemoveSticker(i)}
            style={style}
            className={place}
          >
            {emoji}
          </button>
        ) : (
          <span key={`${s.x},${s.y}`} style={style} className={place}>
            {emoji}
          </span>
        )
      })}
    </div>
  )
}
