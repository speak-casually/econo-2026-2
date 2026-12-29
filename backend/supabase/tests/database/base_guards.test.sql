-- BE-01 막혀야 하는 경로: PR #5 리뷰와 PR #2 기획 리뷰(11/27)에서 나온 규칙
begin;
select plan(31);

-- 준비 (postgres): a, b 일반 사용자, e 관리자
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local', '{"role":"admin"}');

select is((select react_deadline_at from public.app_config), '2026-12-31 23:59:00+09'::timestamptz, 'react deadline is 12/31 23:59 KST');
-- 실제 마감일이 지나도 테스트가 돌도록 상대 시각으로 둔다
update public.app_config set deadline_at = now() + interval '1 day', open_at = now() + interval '2 days',
  tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';

-- 공개 전 잠금 ------------------------------------------------------------------
update public.app_config set service_open_at = now() + interval '1 day';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is(public.is_service_open(), false, 'service closed for normal user before open');
select throws_ok($$ select public.complete_profile('에이', null, true) $$, 'P0001', 'service_not_open', 'normal user cannot sign up before open');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is(public.is_service_open(), true, 'service open for admin before open');
select lives_ok($$ select public.complete_profile('관리자', null, true) $$, 'admin can sign up before open');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","user_metadata":{"role":"admin"}}', true);
select is(public.is_admin(), false, 'is_admin ignores user_metadata');

reset role;
update public.app_config set service_open_at = now() - interval '1 day';
set local role authenticated;

-- 아바타 경로 (RPC) --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public.complete_profile('에이', '00000000-0000-0000-0000-00000000000b/x.png', true) $$,
  'P0001', 'invalid_photo_path', 'rpc: other user folder rejected');
select throws_ok($$ select public.complete_profile('에이', 'x.png', true) $$,
  'P0001', 'invalid_photo_path', 'rpc: path without folder rejected');
select throws_ok($$ select public.complete_profile('에이', '00000000-0000-0000-0000-00000000000a/', true) $$,
  'P0001', 'invalid_photo_path', 'rpc: empty file name rejected');
select lives_ok($$ select public.complete_profile('에이', '00000000-0000-0000-0000-00000000000a/x.png', true) $$,
  'rpc: own folder accepted');

-- 아바타 경로 (직접 update) --------------------------------------------------------
select throws_ok($$ update public.profiles set avatar_path = '00000000-0000-0000-0000-00000000000b/x.png' where id = auth.uid() $$,
  '42501', null, 'update: other user folder rejected');
select throws_ok($$ update public.profiles set avatar_path = '00000000-0000-0000-0000-00000000000a/' where id = auth.uid() $$,
  '42501', null, 'update: empty file name rejected');
select lives_ok($$ update public.profiles set avatar_path = null where id = auth.uid() $$, 'update: null avatar accepted');

-- 보이지 않는 문자만 있는 닉네임 ------------------------------------------------------
select throws_ok($$ update public.profiles set nickname = E'\t\t' where id = auth.uid() $$, '23514', null, 'tab-only nickname rejected');
select throws_ok($$ update public.profiles set nickname = '　　' where id = auth.uid() $$, '23514', null, 'full-width-space-only nickname rejected');
select lives_ok($$ update public.profiles set nickname = '　눈사람' where id = auth.uid() $$, 'nickname with visible chars accepted');

-- 열 권한과 직접 쓰기 ---------------------------------------------------------------
select lives_ok($$ update public.user_settings set kakao_notify = false where user_id = auth.uid() $$, 'kakao_notify editable');
select throws_ok($$ update public.user_settings set first_home_visit_at = now() where user_id = auth.uid() $$, '42501', null, 'first_home_visit_at not editable');
select throws_ok($$ update public.profiles set created_at = now() where id = auth.uid() $$, '42501', null, 'created_at not editable');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ insert into public.profiles (id, nickname) values (auth.uid(), '비') $$, '42501', null, 'direct insert into profiles denied');
update public.profiles set nickname = 'hacked' where id = '00000000-0000-0000-0000-00000000000a';
select isnt((select nickname from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'hacked', 'b cannot update a profile');

-- 아바타 Storage: 본인 폴더는 올리기·읽기·바꾸기·지우기, 남의 폴더는 막힘 ----------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                   values ('avatars', '00000000-0000-0000-0000-00000000000a/me.png', '00000000-0000-0000-0000-00000000000a') $$,
  'storage: upload to own folder');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars' and name = '00000000-0000-0000-0000-00000000000a/me.png'),
  1, 'storage: owner can see own object (needed for upsert, replace, delete)');
select results_eq($$ with u as (update storage.objects set metadata = '{"v":2}'
                                 where bucket_id = 'avatars' and name = '00000000-0000-0000-0000-00000000000a/me.png' returning 1)
                    select count(*)::int from u $$, $$ values (1) $$, 'storage: owner can replace own object');
-- 삭제는 storage.objects에 직접 delete를 막는 트리거가 있어서 SQL로 시험할 수 없다. Storage API로 확인한다(PR 검증 표).
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('avatars', '00000000-0000-0000-0000-00000000000b/me.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'storage: upload to other user folder denied');

-- 마감 후 닉네임 수정 불가 (사진은 계속) --------------------------------------------------
reset role;
update public.app_config set deadline_at = now() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ update public.profiles set nickname = '바꿈' where id = auth.uid() $$, 'P0001', 'deadline_passed', 'nickname locked after deadline');
select lives_ok($$ update public.profiles set avatar_path = '00000000-0000-0000-0000-00000000000a/new.png' where id = auth.uid() $$, 'avatar still editable after deadline');
select lives_ok($$ update public.profiles set avatar_path = '00000000-0000-0000-0000-00000000000a/new.png', nickname = nickname where id = auth.uid() $$, 'unchanged nickname in update is fine after deadline');

-- 관리자 프로필 초기화(BE-13)는 security definer로 돌기 때문에 마감 후에도 닉네임을 바꿀 수 있어야 한다
reset role;
select lives_ok($$ update public.profiles set nickname = '초기화됨' where id = '00000000-0000-0000-0000-00000000000a' $$, 'definer role can reset nickname after deadline');

-- 공개 전에는 아바타도 못 올린다
update public.app_config set service_open_at = now() + interval '1 day';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('avatars', '00000000-0000-0000-0000-00000000000b/me.png', '00000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'storage: upload denied before open');
select is(public.is_service_open(), false, 'still closed for b');

select * from finish();
rollback;
