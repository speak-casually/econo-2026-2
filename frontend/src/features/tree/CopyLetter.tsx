import { useState, type ReactNode } from 'react'

type CopyNote = 'copied' | 'copy_failed' | null

// [편지 복사] under a letter that a save rejected for good, so a long letter written near the deadline is not lost.
// children are extra buttons that sit beside it.
export function CopyLetter({ letter, children }: { letter: string; children?: ReactNode }) {
  const [note, setNote] = useState<CopyNote>(null)

  function copy() {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(letter))
      .then(
        () => setNote('copied'),
        () => setNote('copy_failed'),
      )
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex gap-2">
        <button type="button" onClick={copy} className="rounded-lg border px-4 py-2">
          편지 복사
        </button>
        {children}
      </div>
      {note && (
        <p role="status" className="text-sm text-subtle">
          {note === 'copied' ? '편지를 복사했어요' : '복사하지 못했어요. 편지를 길게 눌러 직접 복사해 주세요'}
        </p>
      )}
    </div>
  )
}
