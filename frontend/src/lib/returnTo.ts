// Same-origin paths only. Browsers strip tabs and newlines and read "\" as "/", so "/\t/host" would leave the site.
export function safeReturnTo(raw: string | null): string {
  if (!raw?.startsWith('/') || /[\p{Cc}\\]/u.test(raw)) return '/'
  const url = new URL(raw, location.origin)
  return url.origin === location.origin ? url.pathname + url.search + url.hash : '/'
}
