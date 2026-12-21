-- BE-18 문의하기 채팅: 사용자는 마이페이지에서 운영진에게 메시지를 보내고, 운영진 답장을 같은 대화에서 본다.
-- 운영진 쪽은 이 레포 밖의 운영 대시보드가 postgres 권한으로 직접 쓴다(sender = 'admin' 행 추가, 사용자 행 read_at 갱신).
-- 사용자를 지우면(1/31 파기의 purge.ts 포함) profiles를 거쳐 대화도 지워진다.

create table public.inquiry_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,  -- 대화 주인. 사용자당 대화 하나
  sender     text not null check (sender in ('user', 'admin')),
  -- 공백만 있는 글은 막는다. btrim은 일반 공백만 지우므로 탭·전각 공백(U+3000)은 정규식으로 본다.
  body       text not null check (char_length(btrim(body)) between 1 and 1000 and body ~ '[^[:space:]　]'),
  created_at timestamptz not null default now(),
  read_at    timestamptz  -- 상대가 읽은 시각. 운영진 메시지는 사용자가, 사용자 메시지는 운영진이 읽으면 채운다
);
create index inquiry_messages_user_id_id on public.inquiry_messages (user_id, id);

alter table public.inquiry_messages enable row level security;
revoke all on public.inquiry_messages from anon, authenticated;
grant select on public.inquiry_messages to authenticated;
-- 쓰기 정책·권한 없음: 사용자는 send_inquiry·mark_inquiry_read로만 쓴다.

create policy "inquiry_messages: owner reads" on public.inquiry_messages
  for select to authenticated using (user_id = (select auth.uid()));

-- 문의도 쓰기 횟수 제한(write_events)에 센다
alter table public.write_events
  drop constraint write_events_kind_check,
  add constraint write_events_kind_check check (kind in ('save', 'report', 'inquiry'));

-- 내 대화에 메시지를 보낸다. 앞뒤 공백·줄바꿈을 지우고 1~1000자. 1시간에 30회.
create function public.send_inquiry(p_body text) returns public.inquiry_messages
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_body text := btrim(p_body, E' \t\r\n　');
  v_row  public.inquiry_messages;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'profile_required'; end if;
  if v_body is null or char_length(v_body) not between 1 and 1000 or v_body !~ '[^[:space:]　]' then
    raise exception 'invalid_body';
  end if;
  perform public.check_rate_limit('inquiry', 30, interval '1 hour');
  insert into public.inquiry_messages (user_id, sender, body) values (v_uid, 'user', v_body)
    returning * into v_row;
  return v_row;
end;
$$;
revoke execute on function public.send_inquiry(text) from public, anon;
grant execute on function public.send_inquiry(text) to authenticated;

-- 내 대화의 운영진 메시지를 모두 읽음으로 둔다
create function public.mark_inquiry_read() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  update public.inquiry_messages set read_at = now()
   where user_id = v_uid and sender = 'admin' and read_at is null;
end;
$$;
revoke execute on function public.mark_inquiry_read() from public, anon;
grant execute on function public.mark_inquiry_read() to authenticated;
