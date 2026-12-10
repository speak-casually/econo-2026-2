import { useState } from 'react'
import { YoutubePlayer } from './YoutubePlayer'
import { draftArt, type GiftDraft } from './gift'
import { LETTER_TEXT, LetterPage, RecordArt } from './GiftItems'
import { GiftSheet } from './GiftSheet'
import { GiftTray } from './GiftTray'
import { fontFamily, type PhotoFrame } from './layout'
import { trayItems } from './trayItems'

// One shot of a frame at reading size; a photo that could not be signed keeps a blank.
function Shot({ url, n, onZoom }: { url: string | null; n: number; onZoom(url: string): void }) {
  return url ? (
    <button type="button" aria-label={`사진 ${n} 크게 보기`} onClick={() => onZoom(url)} className="block aspect-square w-full overflow-hidden">
      <img src={url} alt="" className="size-full object-cover" />
    </button>
  ) : (
    <div className="aspect-square w-full bg-field" />
  )
}

function Framed({ frame, urls, onZoom }: { frame: PhotoFrame; urls: (string | null)[]; onZoom(url: string): void }) {
  const shots = urls.map((url, i) => <Shot key={i} url={url} n={i + 1} onZoom={onZoom} />)
  if (frame === 'four') return <div className="mx-auto flex w-44 flex-col gap-1.5 bg-[#222] p-2">{shots}</div>
  if (frame === 'pola') return <div className="mx-auto w-64 bg-white px-3 pt-3 pb-10 shadow-md">{shots}</div>
  return <div className="mx-auto w-72 overflow-hidden rounded-lg">{shots}</div>
}

// A box opened as it was packed: its inside from above, and each thing on tapping lies open large. Only for
// gifts that came with a layout; the rest keep the plain list.
export function PackedGift({
  draft,
  songTitle,
  onZoom,
}: {
  draft: GiftDraft
  songTitle: string | null
  onZoom(url: string): void
}) {
  const [viewing, setViewing] = useState<string | null>(null)
  const items = trayItems(draft)
  const group = draft.photoGroups.find((g) => g.key === viewing)
  const title = viewing === 'letter' ? '편지' : viewing === 'record' ? draft.record.title || '음반' : '사진'

  return (
    <>
      <GiftTray art={draftArt(draft)} items={items} onPick={setViewing} />
      <p className="text-center text-sm text-muted">상자 속 물품을 눌러 보세요</p>
      {viewing && (viewing === 'letter' || viewing === 'record' || group) && (
        <GiftSheet title={title} onClose={() => setViewing(null)}>
          {viewing === 'letter' && (
            <LetterPage paper={draft.letterStyle.paper} drawingUrl={draft.letterDrawing?.url} className="mx-auto" style={{ width: 'min(100%, 39vh)' }}>
              <div className="absolute inset-0 overflow-y-auto">
                <p className={`break-words whitespace-pre-wrap ${LETTER_TEXT}`} style={{ fontFamily: fontFamily(draft.letterStyle.font), fontSize: draft.letterStyle.size }}>
                  {draft.letter}
                </p>
              </div>
            </LetterPage>
          )}
          {group && <Framed frame={group.frame} urls={group.photos.map((p) => p.preview)} onZoom={onZoom} />}
          {viewing === 'record' && draft.music && (
            <>
              <div className="mx-auto size-[140px]">
                <div className="w-fit origin-top-left scale-[1.8]">
                  <div className="w-fit motion-safe:animate-[spin_8s_linear_infinite]">
                    <RecordArt color={draft.record.color} title={draft.record.title} videoId={draft.music.videoId} />
                  </div>
                </div>
              </div>
              <YoutubePlayer videoId={draft.music.videoId} title={songTitle} />
            </>
          )}
        </GiftSheet>
      )}
    </>
  )
}
