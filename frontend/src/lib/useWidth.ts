import { useLayoutEffect, useRef, useState } from 'react'

// The width of an element as it changes, for things drawn in px that must follow their container. fallback holds
// until the element is measured, and on the server.
export function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth || fallback)
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width || fallback))
    watch.observe(el)
    return () => watch.disconnect()
  }, [fallback])
  return [ref, width] as const
}
