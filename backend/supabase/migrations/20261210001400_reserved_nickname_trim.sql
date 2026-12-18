-- 예약 닉네임 앞뒤 공백 우회 막기

-- ' 숨김 사용자 '처럼 앞뒤에 공백을 붙이면 화면에서는 '숨김 사용자'로 보이는데 검사는 통과했다.
-- 닉네임 check와 같은 공백 기준(공백 문자류 + 전각 공백)으로 앞뒤를 잘라 비교한다. 저장 값은 그대로 둔다.
create or replace function public.reserve_hidden_nickname() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if regexp_replace(new.nickname, '^[[:space:]　]+|[[:space:]　]+$', '', 'g') = '숨김 사용자'
     and (tg_op = 'INSERT' or old.nickname is distinct from new.nickname)
     and coalesce(current_setting('app.admin_reset', true), '') <> 'on' then
    raise exception 'nickname_reserved';
  end if;
  return new;
end;
$$;
