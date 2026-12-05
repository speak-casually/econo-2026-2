-- BE-12 notification_targets: 알림을 켜고 토큰이 있는 사람만. 클라이언트는 함수도 로그도 못 쓴다
begin;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local');
-- a: 켬+토큰+failed 기록, b: 끔+토큰, c: 켬+토큰 없음, d: 켬+토큰+기록 없음, e: 켬+토큰+sent 기록
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at, kakao_notify) values
  ('00000000-0000-0000-0000-00000000000a', now(), now(), true),
  ('00000000-0000-0000-0000-00000000000b', now(), now(), false),
  ('00000000-0000-0000-0000-00000000000c', now(), now(), true),
  ('00000000-0000-0000-0000-00000000000d', now(), now(), true),
  ('00000000-0000-0000-0000-00000000000e', now(), now(), true);
insert into public.kakao_tokens (user_id, kakao_user_id, enc_refresh_token, iv) values
  ('00000000-0000-0000-0000-00000000000a', '1', 'c', 'i'),
  ('00000000-0000-0000-0000-00000000000b', '2', 'c', 'i'),
  ('00000000-0000-0000-0000-00000000000d', '4', 'c', 'i'),
  ('00000000-0000-0000-0000-00000000000e', '5', 'c', 'i');
insert into public.notification_logs (user_id, status) values
  ('00000000-0000-0000-0000-00000000000a', 'failed'), ('00000000-0000-0000-0000-00000000000e', 'sent');

select is((select array_agg(t order by t) from public.notification_targets() t),
  array['00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000e']::uuid[], 'only notify-on users with a token are targets');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select * from public.notification_targets() $$, '42501', null, 'authenticated cannot call notification_targets');
select throws_ok($$ select * from public.notification_logs $$, '42501', null, 'authenticated cannot read logs');
select throws_ok($$ update public.notification_logs set status = 'sent' $$, '42501', null, 'authenticated cannot write logs');
select throws_ok($$ select * from public.claim_notifications('all') $$, '42501', null, 'authenticated cannot claim');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.notification_targets() $$, '42501', null, 'anon cannot call notification_targets');
select throws_ok($$ select * from public.notification_logs $$, '42501', null, 'anon cannot read logs');

reset role;
set local role service_role;
select is((select count(*)::int from public.notification_targets()), 3, 'service_role can call notification_targets');

-- 보내기 전에 잡기: 잡힌 사람(sending)과 sent인 사람은 어느 모드에서도 다시 잡히지 않는다
select is((select array_agg(c) from public.claim_notifications('retry_failed') c),
  array['00000000-0000-0000-0000-00000000000a']::uuid[], 'retry_failed claims only failed');
select is((select count(*)::int from public.claim_notifications('retry_failed')), 0, 'claimed user is not claimed again by retry');
select is((select array_agg(c) from public.claim_notifications('all') c),
  array['00000000-0000-0000-0000-00000000000d']::uuid[], 'all claims unlogged, skips sending and sent');
select is((select count(*)::int from public.claim_notifications('all')), 0, 'second all run claims nobody');
reset role;
select is((select attempts from public.notification_logs where user_id = '00000000-0000-0000-0000-00000000000a'), 2, 'retry counts an attempt');
set local role service_role;
select throws_ok($$ select * from public.claim_notifications('purge') $$, 'P0001', 'invalid_mode', 'unknown mode rejected');
reset role;

-- 묶음 단위로 잡기: p_limit명까지만, 실행 시작(p_before) 뒤에 failed가 된 사람은 그 실행에서 다시 잡지 않는다
update public.notification_logs set status = 'failed'
 where user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d');
set local role service_role;
select is((select count(*)::int from public.claim_notifications('retry_failed', 100, now() - interval '1 minute')), 0,
  'failed after run start is not claimed again in that run');
select is((select array_agg(c) from public.claim_notifications('all', 1) c),
  array['00000000-0000-0000-0000-00000000000a']::uuid[], 'all claims at most p_limit');
select is((select array_agg(c) from public.claim_notifications('all', 1) c),
  array['00000000-0000-0000-0000-00000000000d']::uuid[], 'next batch claims the rest');
select is((select count(*)::int from public.claim_notifications('all', 1)), 0, 'empty batch ends the run');

select * from finish();
rollback;
