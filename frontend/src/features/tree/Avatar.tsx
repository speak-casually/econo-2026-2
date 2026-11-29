import { initial } from '../../lib/text'
import { avatarUrl, type TreeCard } from './api'

// Fills its parent; the parent sets the size and the initial's font size.
export function Avatar({ author }: { author: TreeCard['author'] }) {
  if (author.avatarPath)
    return (
      <img
        src={avatarUrl(author.avatarPath)}
        alt=""
        width={32}
        height={32}
        loading="lazy"
        decoding="async"
        className="size-full object-cover"
      />
    )
  return (
    <span className="flex size-full items-center justify-center font-semibold text-avatar-foreground">
      {initial(author.nickname) || '🎁'}
    </span>
  )
}
