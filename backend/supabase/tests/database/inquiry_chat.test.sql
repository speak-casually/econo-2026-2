-- BE-18 문의하기 채팅: 내 대화만 읽고, 쓰기는 send_inquiry·mark_inquiry_read로만. 본문 검사, 1시간 30회, 파기 cascade
begin;
select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'e1@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'e2@test.local'),
  ('00000000-0000-0000-0000-0000000000e3', 'e3@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000000e1', '하나'), ('00000000-0000-0000-0000-0000000000e2', '둘');

-- 보내기 ------------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select is((select body from public.send_inquiry(E'  \n 로그인이 안 돼요 \t ')), '로그인이 안 돼요', 'body is trimmed');
select is((select sender from public.inquiry_messages), 'user', 'sent as user');
select is((select body from public.send_inquiry('🎄' || repeat('가', 999))), '🎄' || repeat('가', 999), '1000 characters with an emoji');
select throws_ok($$ select public.send_inquiry('   ') $$, 'P0001', 'invalid_body', 'spaces only');
select throws_ok($$ select public.send_inquiry(E'\t　\n') $$, 'P0001', 'invalid_body', 'tab and ideographic space only');
select throws_ok($$ select public.send_inquiry(null) $$, 'P0001', 'invalid_body', 'null body');
select throws_ok($$ select public.send_inquiry(repeat('가', 1001)) $$, 'P0001', 'invalid_body', '1001 characters');
reset role;

select throws_ok($$ insert into public.inquiry_messages (user_id, sender, body) values ('00000000-0000-0000-0000-0000000000e1', 'admin', '　') $$,
  '23514', null, 'the table refuses a blank body from the dashboard too');

-- 운영진 답장(대시보드는 postgres로 쓴다)
insert into public.inquiry_messages (user_id, sender, body) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin', '확인해 볼게요'),
  ('00000000-0000-0000-0000-0000000000e1', 'admin', '다시 해 보시겠어요?'),
  ('00000000-0000-0000-0000-0000000000e2', 'admin', '둘에게 답장');

-- 읽기와 직접 쓰기 ------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select is((select count(*)::int from public.inquiry_messages), 4, 'user reads own thread with replies');
select is((select count(*)::int from public.inquiry_messages where user_id = '00000000-0000-0000-0000-0000000000e2'), 0,
  'another user thread is invisible');
select throws_ok($$ insert into public.inquiry_messages (user_id, sender, body) values (auth.uid(), 'admin', '가짜 답장') $$,
  '42501', null, 'client cannot insert');
select throws_ok($$ update public.inquiry_messages set read_at = now() $$, '42501', null, 'client cannot update');
select throws_ok($$ delete from public.inquiry_messages $$, '42501', null, 'client cannot delete');

-- 읽음 표시: 내 대화의 운영진 메시지만
select lives_ok($$ select public.mark_inquiry_read() $$, 'mark read');
select is((select count(*)::int from public.inquiry_messages where sender = 'admin' and read_at is null), 0, 'my admin messages are read');
select is((select count(*)::int from public.inquiry_messages where sender = 'user' and read_at is not null), 0,
  'my own messages stay unread by operators');
reset role;
select is((select count(*)::int from public.inquiry_messages
            where user_id = '00000000-0000-0000-0000-0000000000e2' and read_at is null), 1, 'another user thread is untouched');

-- 비로그인, 프로필 없음 ------------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select public.send_inquiry('안녕') $$, '42501', null, 'anon cannot send');
select throws_ok($$ select public.mark_inquiry_read() $$, '42501', null, 'anon cannot mark read');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', true);
select throws_ok($$ select public.send_inquiry('안녕') $$, 'P0001', 'profile_required', 'no profile, no inquiry');
reset role;

-- 1시간 30회: 지난 기록 29회 + 1회까지 되고 다음은 rate_limited. 2시간 전 기록은 세지 않는다
insert into public.write_events (user_id, kind, created_at)
  select '00000000-0000-0000-0000-0000000000e2'::uuid, 'inquiry', now() from generate_series(1, 29)
  union all
  select '00000000-0000-0000-0000-0000000000e2'::uuid, 'inquiry', now() - interval '2 hours' from generate_series(1, 5);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select lives_ok($$ select public.send_inquiry('서른 번째') $$, '30th message in an hour');
select throws_ok($$ select public.send_inquiry('서른한 번째') $$, 'P0001', 'rate_limited', '31st message in an hour');
reset role;

-- 사용자를 지우면 대화도 지워진다(purge.ts)
delete from auth.users where id = '00000000-0000-0000-0000-0000000000e1';
select is((select count(*)::int from public.inquiry_messages where user_id = '00000000-0000-0000-0000-0000000000e1'), 0,
  'deleting the user deletes the thread');

select * from finish();
rollback;
