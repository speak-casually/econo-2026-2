import { startTransition, useEffect, useState } from 'react'

// False until the screen that calls it has been painted once, for a part slow enough to draw that the rest should show
// first. The second frame starts only after the first is on its way out; useDeferredValue does not wait for that, and
// a busy browser then shows both at once.
export function usePainted(): boolean {
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => startTransition(() => setPainted(true)))
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return painted
}
