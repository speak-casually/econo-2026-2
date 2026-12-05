import { useState } from 'react'
import { countChars } from '../../../lib/text'
import { lookupYoutube } from '../api'
import { youtubeThumbnail, YOUTUBE_FAILURE_MESSAGE, itemCount, type GiftDraft, type GiftMusic, type YoutubeFailure } from '../gift'
import { RecordArt } from '../GiftItems'
import { GiftSheet } from '../GiftSheet'
import { cutTitle, RECORD_COLORS, RECORD_TITLE_MAX, slotFor } from '../layout'

type Lookup = { status: 'idle' } | { status: 'checking' } | { status: 'failed'; reason: YoutubeFailure }

// A song from a pasted YouTube link, shown in the box as an LP: the video's picture in its label, a color for the
// ring and a title of up to 20 characters. The title starts as the song's own and can be changed.
export function RecordSheet({ draft, edit, onClose }: { draft: GiftDraft; edit(next: Partial<GiftDraft>): void; onClose(): void }) {
  const [music, setMusic] = useState<GiftMusic | null>(draft.music)
  const [color, setColor] = useState(draft.record.color)
  const [title, setTitle] = useState(draft.record.title)
  const [url, setUrl] = useState('')
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' })

  async function check() {
    if (!url.trim()) return
    setLookup({ status: 'checking' })
    const result = await lookupYoutube(url).catch((e: unknown) => {
      console.error('youtube lookup threw', e)
      return { failure: 'failed' as const }
    })
    if ('music' in result) {
      setMusic(result.music)
      setTitle(cutTitle(result.music.meta?.title ?? ''))
      setUrl('')
      setLookup({ status: 'idle' })
    } else {
      setLookup({ status: 'failed', reason: result.failure })
    }
  }

  function save() {
    // A record new to the box takes the next free place in the tray; one already there stays where it lies.
    edit({ music, record: { ...draft.record, color, title, at: draft.music ? draft.record.at : slotFor(itemCount(draft)) } })
    onClose()
  }

  return (
    <GiftSheet title="음반 넣기" onClose={onClose}>
      {music ? (
        <div className="flex items-center gap-3 rounded-lg border p-2">
          <img src={youtubeThumbnail(music.videoId)} alt="" className="aspect-video w-28 shrink-0 rounded object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{music.meta?.title ?? '넣어 둔 노래'}</p>
            {music.meta && <p className="truncate text-sm text-subtle">{music.meta.author}</p>}
          </div>
          <button type="button" onClick={() => setMusic(null)} className="shrink-0 rounded-lg border px-3 py-1.5 text-sm">
            빼기
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void check()
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            inputMode="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setLookup({ status: 'idle' })
            }}
            aria-label="YouTube 링크"
            placeholder="YouTube 링크 붙여넣기"
            className="min-w-0 flex-1 rounded-lg border px-3 py-2"
          />
          <button type="submit" disabled={lookup.status === 'checking' || !url.trim()} className="shrink-0 rounded-lg border px-4 py-2 disabled:opacity-50">
            {lookup.status === 'checking' ? '확인 중…' : '확인'}
          </button>
        </form>
      )}
      {lookup.status === 'failed' && (
        <p role="alert" className="text-sm text-danger">
          {YOUTUBE_FAILURE_MESSAGE[lookup.reason]}
        </p>
      )}
      {music && (
        <>
          <label className="flex flex-col gap-1 text-sm">
            음반 제목
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(cutTitle(e.target.value))}
              className="min-h-11 rounded-lg border px-3 text-base"
            />
            <span className="text-right text-xs text-muted">
              {countChars(title)}/{RECORD_TITLE_MAX}
            </span>
          </label>
          <div role="group" aria-label="음반 가장자리 색" className="flex flex-wrap gap-3">
            {RECORD_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`음반 색 ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={`size-11 rounded-full border-2 ${color === c ? 'border-primary ring-2 ring-primary-line' : 'border-line'}`}
                style={{ background: c }}
              />
            ))}
          </div>
          <div aria-hidden className="flex justify-center py-6">
            <div className="scale-[2]">
              <RecordArt color={color} title={title} videoId={music.videoId} />
            </div>
          </div>
        </>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className="rounded-lg border px-4 py-3">
          취소
        </button>
        <button type="button" onClick={save} disabled={!music} className="flex-1 btn-primary">
          상자에 넣기
        </button>
      </div>
    </GiftSheet>
  )
}
