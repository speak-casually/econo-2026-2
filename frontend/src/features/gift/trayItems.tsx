import type { GiftDraft } from './gift'
import { LetterArt, PhotoArt, RecordArt } from './GiftItems'
import type { TrayItem } from './GiftTray'
import { PHOTO_FRAMES } from './layout'

const frameLabel = (draft: GiftDraft, key: string) => {
  const frame = draft.photoGroups.find((g) => g.key === key)?.frame
  return PHOTO_FRAMES.find((f) => f.id === frame)?.label ?? '사진'
}

// What lies in the box as tray items: the letter, each frame of photos, the record. The editor and the opening
// screen both draw the tray from this, so a gift opens looking as it was packed.
export function trayItems(draft: GiftDraft): TrayItem[] {
  const letter = draft.letter.trim()
  return [
    ...(letter
      ? [
          {
            key: 'letter',
            label: '편지',
            at: draft.letterAt,
            node: <LetterArt paper={draft.letterStyle.paper} font={draft.letterStyle.font} text={letter} drawingUrl={draft.letterDrawing?.url} />,
          },
        ]
      : []),
    ...draft.photoGroups.map((g) => ({
      key: g.key,
      label: `${frameLabel(draft, g.key)} 사진`,
      at: g.at,
      node: <PhotoArt frame={g.frame} urls={g.photos.map((p) => p.preview)} />,
    })),
    ...(draft.music
      ? [
          {
            key: 'record',
            label: `음반 ${draft.record.title || '노래'}`,
            at: draft.record.at,
            node: <RecordArt color={draft.record.color} title={draft.record.title} videoId={draft.music.videoId} />,
          },
        ]
      : []),
  ]
}
