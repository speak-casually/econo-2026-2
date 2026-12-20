-- BE-01 연락처 인증: 인증한 값만 저장된다. 코드 만료·시도·상한, 마지막 연락처 삭제 금지, 개봉 후 잠금
begin;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'c1@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'c2@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'c3@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000000c1', '하나'), ('00000000-0000-0000-0000-0000000000c2', '둘');
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at) values
  ('00000000-0000-0000-0000-0000000000c1', now(), now()), ('00000000-0000-0000-0000-0000000000c2', now(), now());
update public.app_config set open_at = now() + interval '1 day';

-- 발급은 service_role만
select lives_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c1', 'sms', '01012340001', '111111') $$,
  'service_role-side issue works');
select throws_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c3', 'sms', '01012340003', '1') $$,
  'P0001', 'profile_required', 'no profile, no code');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select throws_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c1', 'sms', '01012340001', '1') $$,
  '42501', null, 'client cannot issue codes');
select throws_ok($$ select * from public.contact_otps $$, '42501', null, 'client cannot read codes');
select throws_ok($$ update public.user_settings set phone = '01099990000', phone_verified_at = now() where user_id = auth.uid() $$,
  '42501', null, 'client cannot write contact columns');

select is(public.verify_contact('sms', '000000'), 'otp_mismatch', 'wrong code');
select is((select phone from public.user_settings where user_id = auth.uid()), null, 'nothing saved before verification');
select is(public.verify_contact('sms', '111111'), 'verified', 'right code verifies');
select is((select phone from public.user_settings where user_id = auth.uid()), '01012340001', 'verified phone saved');
select is(public.verify_contact('sms', '111111'), 'otp_not_found', 'a code works once');
select throws_ok($$ select public.clear_contact('sms') $$, 'P0001', 'last_contact', 'last contact cannot be removed');
reset role;

-- 시도 5회, 만료
select lives_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c1', 'email', 'one@mail.test', '222222') $$,
  'issue email code');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select public.verify_contact('email', '000000'), public.verify_contact('email', '000001'), public.verify_contact('email', '000002'),
       public.verify_contact('email', '000003');
select is(public.verify_contact('email', '000004'), 'otp_too_many_attempts', 'fifth wrong code locks the code');
select is(public.verify_contact('email', '222222'), 'otp_too_many_attempts', 'locked code stays locked');
reset role;
update public.contact_otps set attempts = 0, expires_at = now() - interval '1 second' where target = 'one@mail.test';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is(public.verify_contact('email', '222222'), 'otp_expired', 'expired code');
reset role;

-- 상한: 같은 대상 10분 3회, 같은 사용자 하루 8회(문자·메일 합산, 거부된 요청은 세지 않는다)
select lives_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'sms', '01012340002', '1');
                   select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'sms', '01012340002', '1');
                   select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'sms', '01012340002', '1') $$,
  'three codes to one number');
select throws_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'sms', '01012340002', '1') $$,
  'P0001', 'rate_limited_target', 'fourth code to the same number in 10 minutes');
select lives_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'email', 'v@mail.test', '1');
                   select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'email', 'w@mail.test', '1');
                   select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'email', 'x@mail.test', '1');
                   select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'email', 'y@mail.test', '1');
                   select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'email', 'z@mail.test', '1') $$,
  'eight codes in a day');
select throws_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c2', 'email', 'q@mail.test', '1') $$,
  'P0001', 'rate_limited_user', 'ninth code in a day');

-- 개봉 후에는 발급·인증·삭제 모두 막힌다
update public.app_config set open_at = now() - interval '1 minute';
select throws_ok($$ select * from public.issue_contact_otp('00000000-0000-0000-0000-0000000000c1', 'sms', '01012349999', '1') $$,
  'P0001', 'deadline_passed', 'no codes after open');

select * from finish();
rollback;
