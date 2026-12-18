-- 예약 닉네임 '숨김 사용자'를 보이지 않는 문자로 우회하지 못하게 막기

-- 앞뒤만 잘라 비교하면 '숨김  사용자'(공백 두 칸), '숨김ㅤ사용자'(한글 채움 문자 U+3164), 폭 없는 공백을 끼운 이름이
-- 화면에서는 '숨김 사용자'와 거의 같게 보이는데 검사는 통과했다.
-- 공백류와 보이지 않는 문자를 모두 지우고 '숨김사용자'와 비교한다. 저장 값은 그대로 둔다.
create or replace function public.reserve_hidden_nickname() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if regexp_replace(new.nickname,
       '[[:space:]\u0085 ᅟᅠ  -‏ -  -⁤　ㅤ﻿ﾠ]',
       '', 'g') = '숨김사용자'
     and (tg_op = 'INSERT' or old.nickname is distinct from new.nickname)
     and coalesce(current_setting('app.admin_reset', true), '') <> 'on' then
    raise exception 'nickname_reserved';
  end if;
  return new;
end;
$$;
