// Same-origin paths only: "//host" and "/\host" are protocol-relative to browsers.
export const safeReturnTo = (raw: string | null): string =>
  raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : '/'
