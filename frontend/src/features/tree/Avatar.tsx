import { useState } from 'react'
import { firstChar } from '../../lib/text'
import { avatarUrl, type TreeCard } from './api'

// Fills its parent; the parent sets the size and the initial's font size.
export function Avatar({ author }: { author: TreeCard['author'] }) {
  const [broken, setBroken] = useState(false)
  if (author.avatarPath && !broken)
    return (
      <img
        src={avatarUrl(author.avatarPath)}
        alt=""
        width={32}
        height={32}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="size-full object-cover"
      />
    )
  return (
    <span className="flex size-full items-center justify-center font-semibold text-avatar-foreground">
      {firstChar(author.nickname) ?? '🎁'}
    </span>
  )
}
