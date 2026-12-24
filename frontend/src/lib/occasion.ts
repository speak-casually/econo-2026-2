import { TOSS } from './toss'

// What the website says about Christmas 2026 and the Toss app, which opens on another day, must not. The open time
// itself comes from app_config in both.
const CHRISTMAS = {
  day: '크리스마스에',
  greeting: '메리 크리스마스',
  letterHead: 'Merry Christmas',
  letters: '크리스마스 편지',
  sentAnyway: '올해 마음을 건넨 것만으로도 충분히 따뜻한 크리스마스예요. ',
  groupExample: '우리 동아리 크리스마스',
  notOpen: '12/21에 열려요',
  notOpenFrom: '12/21 00:00부터 ',
  // Every row and photo is deleted on this day (backend/supabase/scripts/purge.ts, run by hand).
  purgeOn: '2027-01-31',
}

const ANY_DAY: typeof CHRISTMAS = {
  day: '약속한 날에',
  greeting: '오늘은 선물 여는 날',
  letterHead: 'Dear you',
  letters: '편지',
  sentAnyway: '마음을 건넨 것만으로도 충분히 따뜻한 하루예요. ',
  groupExample: '우리 동아리',
  notOpen: '아직 열리지 않았어요',
  notOpenFrom: '문을 열면 ',
  purgeOn: '2027-03-31',
}

export const OCCASION = TOSS ? ANY_DAY : CHRISTMAS
