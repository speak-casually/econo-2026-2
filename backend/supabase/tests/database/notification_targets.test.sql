-- BE-12 notification_targets: 알림을 켜고 토큰이 있는 사람만. 클라이언트는 함수도 로그도 못 쓴다
begin;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
-- a: 켬+토큰(대상), b: 끔+토큰, c: 켬+토큰 없음
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at, kakao_notify) values
  ('00000000-0000-0000-0000-00000000000a', now(), now(), true),
  ('00000000-0000-0000-0000-00000000000b', now(), now(), false),
  ('00000000-0000-0000-0000-00000000000c', now(), now(), true);
insert into public.kakao_tokens (user_id, kakao_user_id, enc_refresh_token, iv) values
  ('00000000-0000-0000-0000-00000000000a', '1', 'c', 'i'),
  ('00000000-0000-0000-0000-00000000000b', '2', 'c', 'i');
insert into public.notification_logs (user_id, status) values ('00000000-0000-0000-0000-00000000000a', 'failed');

select is((select array_agg(t) from public.notification_targets() t),
  array['00000000-0000-0000-0000-00000000000a']::uuid[], 'only notify-on users with a token are targets');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select * from public.notification_targets() $$, '42501', null, 'authenticated cannot call notification_targets');
select throws_ok($$ select * from public.notification_logs $$, '42501', null, 'authenticated cannot read logs');
select throws_ok($$ update public.notification_logs set status = 'sent' $$, '42501', null, 'authenticated cannot write logs');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.notification_targets() $$, '42501', null, 'anon cannot call notification_targets');
select throws_ok($$ select * from public.notification_logs $$, '42501', null, 'anon cannot read logs');

reset role;
set local role service_role;
select is((select count(*)::int from public.notification_targets()), 1, 'service_role can call notification_targets');

select * from finish();
rollback;
