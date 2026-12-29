-- BE-06 그룹 만들기·초대·참여
begin;
select plan(28);
-- 실제 마감일이 지나도 테스트가 돌도록 상대 시각으로 둔다
update public.app_config set deadline_at = now() + interval '1 day', open_at = now() + interval '2 days',
  tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';

-- 준비: a 만든 사람, b 참여자, c 그룹 밖, e 관리자. 모두 프로필이 있다(멤버는 profiles를 가리킨다)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'),
  ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨'),
  ('00000000-0000-0000-0000-00000000000e', '관리자');

-- 정원 시험용 사용자 99명 (f0001 ~ f0099)
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000f' || lpad(i::text, 4, '0'))::uuid, 'f' || i || '@test.local'
  from generate_series(1, 99) i;
insert into public.profiles (id, nickname)
select ('00000000-0000-0000-0000-0000000f' || lpad(i::text, 4, '0'))::uuid, '멤버' || i
  from generate_series(1, 99) i;

-- 공개 전: 일반 사용자는 못 만들고 못 들어간다 -------------------------------------------
update public.app_config set service_open_at = now() + interval '1 day';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select * from public.create_group('일찍', false) $$, 'P0001', 'service_not_open', 'create rejected before open');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select set_config('test.early_code', (select invite_code from public.create_group('관리자 시험', false)), true);
select isnt(current_setting('test.early_code'), '', 'admin can create before open');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(format($$ select public.join_group(%L) $$, current_setting('test.early_code')), 'P0001', 'service_not_open', 'join rejected before open');

reset role;
update public.app_config set service_open_at = now() - interval '1 day';
set local role authenticated;

-- 만들기 -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('test.group_code', (select invite_code from public.create_group('우리 동아리 크리스마스', false)), true);
select is((select count(*)::int from public.groups where name = '우리 동아리 크리스마스'), 1, 'group created');
select is((select count(*)::int from public.group_members m join public.groups g on g.id = m.group_id
            where g.name = '우리 동아리 크리스마스'), 1, 'creator is the only member');
select is((select char_length(current_setting('test.group_code'))), 8, 'invite code has 8 chars');

select throws_ok($$ select * from public.create_group('123456789012345678901', false) $$, '23514', null, '21-char name rejected');
select throws_ok($$ select * from public.create_group('   ', false) $$, '23514', null, 'whitespace-only name rejected');
select throws_ok($$ select * from public.create_group('　　', false) $$, '23514', null, 'full-width-space-only name rejected');
select throws_ok($$ select * from public.create_group('모두 마니또', true) $$, 'P0001', 'manito_box_required', 'all-manito without box rejected');
select is((select count(*)::int from public.groups where name = '모두 마니또'), 0, 'no group left behind');

-- 직접 쓰기는 막힌다
select throws_ok($$ insert into public.groups (name, created_by) values ('직접', auth.uid()) $$, '42501', null, 'direct insert into groups denied');
select throws_ok(format($$ insert into public.group_members (group_id, user_id)
                           select id, '00000000-0000-0000-0000-00000000000c' from public.groups where invite_code = %L $$,
                        current_setting('test.group_code')),
                 '42501', null, 'direct insert into group_members denied');

-- 초대 랜딩 (비로그인) --------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select results_eq(format($$ select group_id, name, member_count, all_manito, is_member from public.get_invite(%L) $$, current_setting('test.group_code')),
                  $$ values (null::uuid, '우리 동아리 크리스마스'::text, 1, false, false) $$,
                  'anon sees name and count only');
select is((select count(*)::int from public.get_invite('zzzzzzzz')), 0, 'unknown code gives no row');

-- 참여 -------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('test.group_id', public.join_group(current_setting('test.group_code'))::text, true);
select is((select member_count from public.get_invite(current_setting('test.group_code'))), 2, 'member count is 2 after join');
select is(public.join_group(current_setting('test.group_code'))::text, current_setting('test.group_id'), 'joining again returns same id');
select is((select count(*)::int from public.group_members where group_id = current_setting('test.group_id')::uuid), 2, 'still 2 members');
select is((select group_id::text from public.get_invite(current_setting('test.group_code'))), current_setting('test.group_id'),
          'member gets group id from invite');
select throws_ok($$ select public.join_group('zzzzzzzz') $$, 'P0001', 'invite_not_found', 'unknown code rejected');

-- 모두 마니또 그룹은 상자 없이 코드만으로 들어갈 수 없다
reset role;
insert into public.groups (name, all_manito, created_by) values ('모두 마니또 그룹', true, '00000000-0000-0000-0000-00000000000a');
select set_config('test.manito_code', (select invite_code from public.groups where name = '모두 마니또 그룹'), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok(format($$ select public.join_group(%L) $$, current_setting('test.manito_code')), 'P0001', 'manito_box_required', 'all-manito join without box rejected');

-- 정원 100명 ----------------------------------------------------------------------------
-- 지금 2명(a, b). 97명을 더 넣어 99명을 만들고, 100번째는 들어오고 101번째는 막힌다
reset role;
insert into public.group_members (group_id, user_id)
select current_setting('test.group_id')::uuid, ('00000000-0000-0000-0000-0000000f' || lpad(i::text, 4, '0'))::uuid
  from generate_series(1, 97) i;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000f0098","role":"authenticated"}', true);
select is(public.join_group(current_setting('test.group_code'))::text, current_setting('test.group_id'), '100th member joins');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000f0099","role":"authenticated"}', true);
select throws_ok(format($$ select public.join_group(%L) $$, current_setting('test.group_code')), 'P0001', 'group_full', '101st member rejected');
-- 이미 멤버인 사람은 정원이 차도 에러 없이 들어온다(정원 검사보다 먼저)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is(public.join_group(current_setting('test.group_code'))::text, current_setting('test.group_id'), 'existing member passes even when full');

-- 마감 후 -------------------------------------------------------------------------------
reset role;
update public.app_config set deadline_at = now() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$ select * from public.create_group('늦은 그룹', false) $$, 'P0001', 'deadline_passed', 'create rejected after deadline');
reset role;
delete from public.group_members where group_id = current_setting('test.group_id')::uuid
   and user_id = '00000000-0000-0000-0000-0000000f0028';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok(format($$ select public.join_group(%L) $$, current_setting('test.group_code')), 'P0001', 'deadline_passed', 'join rejected after deadline');

-- 비로그인은 만들기·참여 불가
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.create_group('익명', false) $$, 'P0001', 'not_authenticated', 'anon cannot create');
select throws_ok(format($$ select public.join_group(%L) $$, current_setting('test.group_code')), 'P0001', 'not_authenticated', 'anon cannot join');

select * from finish();
rollback;
