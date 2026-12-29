import { memo, useEffect, useRef, type CanvasHTMLAttributes, type SVGProps } from 'react'
import { icon, snow, svgRoot, type IconName } from './art'

const camel = (name: string) => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
const propName = (attr: string) => (attr === 'class' ? 'className' : /^(aria|data)-/.test(attr) ? attr : camel(attr))

// Renders an SVG string from design/art.ts. The string is our own markup, never user input: art.ts escapes every
// value it interpolates. A whole <svg> becomes that <svg>; a fragment becomes a <g> for use inside one. memo: a picture is
// tens of kilobytes, too much to read again whenever the screen around it changes.
export const Art = memo(function Art({ html, ...props }: { html: string } & SVGProps<SVGSVGElement>) {
  const root = svgRoot(html)
  if (!root) return <g {...(props as SVGProps<SVGGElement>)} dangerouslySetInnerHTML={{ __html: html }} />
  const { style, ...attrs } = root.attrs
  const own = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [propName(k), v]))
  const ownStyle = style
    ? Object.fromEntries(style.split(';').filter(Boolean).map((d) => d.split(':').map((x) => x.trim())).map(([k, v]) => [camel(k), v]))
    : undefined
  return <svg {...own} style={ownStyle} {...props} dangerouslySetInnerHTML={{ __html: root.inner }} />
})

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return <Art html={icon[name]} {...props} />
}

// Falling snow. Draws one still frame under prefers-reduced-motion and pauses while the tab is hidden.
export function Snow({
  density,
  speed,
  ...props
}: { density?: number; speed?: number } & CanvasHTMLAttributes<HTMLCanvasElement>) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => snow(ref.current!, { density, speed }), [density, speed])
  return <canvas ref={ref} className="snow" aria-hidden="true" {...props} />
}
