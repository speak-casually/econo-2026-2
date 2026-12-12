export type CarolCredit = { title: string; artist: string; url: string; license: string }

// The rows of the table in public/carols/CREDITS.md: 파일 | 제목 | 연주자 | 출처 URL | 라이선스.
export function parseCarolCredits(markdown: string): CarolCredit[] {
  return markdown
    .split('\n')
    .filter((line) => line.trim().startsWith('|'))
    .slice(2)
    .map((line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 5)
    .map(([, title, artist, url, license]) => ({ title, artist, url, license }))
}
