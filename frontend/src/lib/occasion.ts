import { TOSS } from './toss'

// What the website says about Christmas 2026 and the Toss app about Seollal 2027. When gifts
// open is each group's own date.
const CHRISTMAS = {
  letterHead: 'Merry Christmas',
  letters: '크리스마스 편지',
  groupExample: '우리 동아리 크리스마스',
  notOpen: '12/21에 열려요',
  notOpenFrom: '12/21 00:00부터 ',
}

const SEOLLAL: typeof CHRISTMAS = {
  letterHead: '새해 복 많이 받으세요',
  letters: '새해 편지',
  groupExample: '우리 동아리 설날',
  notOpen: '아직 열리지 않았어요',
  notOpenFrom: '문을 열면 ',
}

export const OCCASION = TOSS ? SEOLLAL : CHRISTMAS

// The website's every row and photo is deleted on this day (backend/supabase/scripts/purge.ts, run by hand). The Toss
// app stays open, so it names no day.
export const WEB_PURGE_ON = '2027-01-31'
