// Code points, to match Postgres char_length; string.length counts UTF-16 units.
export const countChars = (s: string): number => [...s].length

// The first character as a reader sees it, so a leading emoji made of several code points (👨‍👩‍👧, 🇰🇷) stays whole.
// Without Intl.Segmenter (Firefox < 125, old WebViews) fall back to the first code point.
export const initial = (s: string): string =>
  typeof Intl.Segmenter === 'function'
    ? ([...new Intl.Segmenter().segment(s.trim())][0]?.segment ?? '')
    : ([...s.trim()][0] ?? '')
