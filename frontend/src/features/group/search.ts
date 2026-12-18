// Lists of people get a search field from this many on; shorter ones are quicker to read through.
export const SEARCH_FROM = 12

// Who matches what was typed, by any part of the nickname, whatever the case or spacing. A nickname typed on a Mac can
// arrive with its Hangul taken apart, so both sides are put back together first.
export function matchNickname<T>(people: T[], query: string, nickname: (p: T) => string): T[] {
  const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '')
  const q = plain(query)
  return q ? people.filter((p) => plain(nickname(p)).includes(q)) : people
}
