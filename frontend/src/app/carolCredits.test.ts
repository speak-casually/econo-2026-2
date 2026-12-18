import { expect, test } from 'vitest'
import { parseCarolCredits } from './carolCredits'

const HEAD = `# 캐롤 출처

배경 캐롤은 CC0, 퍼블릭 도메인, CC BY 녹음만 써요.

| 파일 | 제목 | 연주자 | 출처 URL | 라이선스 |
|---|---|---|---|---|
`

test('a credits file with no songs yet lists nothing', () => {
  expect(parseCarolCredits(HEAD)).toEqual([])
})

test('each table row is one song', () => {
  const md = `${HEAD}| jingle.mp3 | Jingle Bells | Kevin MacLeod | https://incompetech.com | CC BY 4.0 |\n| silent.mp3 | Silent Night | US Army Band | https://example.org/silent | 퍼블릭 도메인 |\n`
  expect(parseCarolCredits(md)).toEqual([
    { title: 'Jingle Bells', artist: 'Kevin MacLeod', url: 'https://incompetech.com', license: 'CC BY 4.0' },
    { title: 'Silent Night', artist: 'US Army Band', url: 'https://example.org/silent', license: '퍼블릭 도메인' },
  ])
})
