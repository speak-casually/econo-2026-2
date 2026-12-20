-- BE-12 notification_targets: 인증된 연락처마다 1건(sms·email). 클라이언트는 함수도 로그도 못 쓴다
begin;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local');
-- a: 문자+메일(문자 failed 기록), b: 연락처 없음, c: 메일만, d: 문자만(기록 없음), e: 문자만(sent 기록)
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at, phone, phone_verified_at, email, email_verified_at) values
  ('00000000-0000-0000-0000-00000000000a', now(), now(), '01011110001', now(), 'a@mail.test', now()),
  ('00000000-0000-0000-0000-00000000000b', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-00000000000c', now(), now(), null, null, 'c@mail.test', now()),
  ('00000000-0000-0000-0000-00000000000d', now(), now(), '01011110004', now(), null, null),
  ('00000000-0000-0000-0000-00000000000e', now(), now(), '01011110005', now(), null, null);
insert into public.notification_logs (user_id, channel, status) values
  ('00000000-0000-0000-0000-00000000000a', 'sms', 'failed'), ('00000000-0000-0000-0000-00000000000e', 'sms', 'sent');

select is((select array_agg(t.user_id || ':' || t.channel || ':' || t.target order by t.user_id, t.channel) from public.notification_targets() t),
  array['00000000-0000-0000-0000-00000000000a:email:a@mail.test', '00000000-0000-0000-0000-00000000000a:sms:01011110001',
        '00000000-0000-0000-0000-00000000000c:email:c@mail.test', '00000000-0000-0000-0000-00000000000d:sms:01011110004',
        '00000000-0000-0000-0000-00000000000e:sms:01011110005'],
  'each verified contact is one target; no contact, no target');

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
select is((select count(*)::int from public.notification_targets()), 5, 'service_role can call notification_targets');

-- 보내기 전에 잡기: 잡힌 것(sending)과 sent인 것은 어느 모드에서도 다시 잡히지 않는다. 단위는 (사람, 채널)
select is((select array_agg(c.user_id || ':' || c.channel) from public.claim_notifications('retry_failed') c),
  array['00000000-0000-0000-0000-00000000000a:sms'], 'retry_failed claims only failed');
select is((select count(*)::int from public.claim_notifications('retry_failed')), 0, 'claimed pair is not claimed again by retry');
select is((select array_agg(c.user_id || ':' || c.channel order by c.user_id, c.channel) from public.claim_notifications('all') c),
  array['00000000-0000-0000-0000-00000000000a:email', '00000000-0000-0000-0000-00000000000c:email',
        '00000000-0000-0000-0000-00000000000d:sms'],
  'all claims unlogged pairs (a gets email too), skips sending and sent');
select is((select count(*)::int from public.claim_notifications('all')), 0, 'second all run claims nothing');
reset role;
select is((select attempts from public.notification_logs where user_id = '00000000-0000-0000-0000-00000000000a' and channel = 'sms'),
  2, 'retry counts an attempt');
set local role service_role;
select throws_ok($$ select * from public.claim_notifications('purge') $$, 'P0001', 'invalid_mode', 'unknown mode rejected');
reset role;

-- 묶음 단위로 잡기: p_limit건까지만, 실행 시작(p_before) 뒤에 failed가 된 것은 그 실행에서 다시 잡지 않는다
update public.notification_logs set status = 'failed'
 where (user_id, channel) in (('00000000-0000-0000-0000-00000000000a', 'sms'), ('00000000-0000-0000-0000-00000000000d', 'sms'));
set local role service_role;
select is((select count(*)::int from public.claim_notifications('retry_failed', 100, now() - interval '1 minute')), 0,
  'failed after run start is not claimed again in that run');
select is((select array_agg(c.user_id || ':' || c.channel) from public.claim_notifications('all', 1) c),
  array['00000000-0000-0000-0000-00000000000a:sms'], 'all claims at most p_limit');
select is((select array_agg(c.user_id || ':' || c.channel) from public.claim_notifications('all', 1) c),
  array['00000000-0000-0000-0000-00000000000d:sms'], 'next batch claims the rest');
select is((select count(*)::int from public.claim_notifications('all', 1)), 0, 'empty batch ends the run');

select * from finish();
rollback;
