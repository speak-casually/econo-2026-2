-- 계정 삭제(삭제 요청 수동 처리, 정책 §7) 때 연쇄 삭제가 남기는 것
-- 1) 보낸 사람이 지워지면 그 사람이 보낸 상자는 겉까지 사라진다(내용 없는 빈 상자가 남지 않는다)
-- 2) 받는 사람이 지워지면 그 사람에게 온 상자는 겉과 속이 함께 사라진다
-- 3) 그룹을 만든 사람이 지워져도 그룹과 다른 멤버는 남는다(방장 권한이 없으므로)
-- 4) 멤버가 0명이 된 그룹은 지워진다(이름·초대 코드가 남지 않는다)
begin;
select plan(26);
-- 실제 마감일이 지나도 테스트가 돌도록 상대 시각으로 둔다
update public.app_config set deadline_at = now() + interval '1 day', open_at = now() + interval '2 days',
  tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'creator@test.local'),
  ('00000000-0000-0000-0000-0000000000a1', 'sender@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'recipient@test.local'),
  ('00000000-0000-0000-0000-0000000000e1', 'member@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'solo@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'm1@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'm2@test.local'),
  ('00000000-0000-0000-0000-0000000000f4', 'm3@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000000c1', '만든이'),
  ('00000000-0000-0000-0000-0000000000a1', '보낸이'),
  ('00000000-0000-0000-0000-0000000000b1', '받는이'),
  ('00000000-0000-0000-0000-0000000000e1', '멤버'),
  ('00000000-0000-0000-0000-0000000000d1', '혼자'),
  ('00000000-0000-0000-0000-0000000000f2', '마니또1'),
  ('00000000-0000-0000-0000-0000000000f3', '마니또2'),
  ('00000000-0000-0000-0000-0000000000f4', '마니또3');
insert into public.groups (id, name, created_by) values
  ('20000000-0000-0000-0000-0000000000f1', '실험', '00000000-0000-0000-0000-0000000000c1'),
  ('20000000-0000-0000-0000-0000000000d1', '혼자 만든 그룹', '00000000-0000-0000-0000-0000000000d1');
insert into public.groups (id, name, all_manito, created_by) values
  ('20000000-0000-0000-0000-0000000000f2', '모두 마니또', true, '00000000-0000-0000-0000-0000000000f2');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1'),
  ('20000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('20000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2'),
  ('20000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f3'),
  ('20000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f4');

-- 보낸이 → 받는이 지정 선물, 보낸이의 마니또, 받는이 → 만든이(delete_gift로 지울 것), 만든이 → 받는이(받는 사람 삭제)
select public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'designated',
  '00000000-0000-0000-0000-0000000000b1', '{"box_color":"red","ribbon_color":"gold","letter":"지정"}');
select public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter":"마니또"}');
select set_config('test.g3', public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1',
  'designated', '00000000-0000-0000-0000-0000000000c1', '{"box_color":"blue","ribbon_color":"gold","letter":"지울 선물"}')::text, true);
select set_config('test.g4', public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1',
  'designated', '00000000-0000-0000-0000-0000000000b1', '{"box_color":"blue","ribbon_color":"gold","letter":"받는이에게"}')::text, true);
select public._insert_gift_box('20000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter":"혼자"}');
select public._insert_gift_box('20000000-0000-0000-0000-0000000000f2', u, 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter":"입장"}')
  from unnest(array['00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f3',
                    '00000000-0000-0000-0000-0000000000f4']::uuid[]) u;

-- 보낸 사람 삭제 -------------------------------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select is((select count(*)::int from public.gift_boxes b
            where b.group_id = '20000000-0000-0000-0000-0000000000f1'
              and not exists (select 1 from public.gift_box_contents c where c.box_id = b.id)),
          0, 'no box without contents after sender deleted');
select is((select count(*)::int from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000f1' and kind = 'manito'),
          0, 'deleted sender manito box is gone (will not be drawn)');
select is((select count(*)::int from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000f1'),
          2, 'other people gifts stay');

-- 보낸 사람이 직접 지우는 경로(delete_gift)도 그대로 된다
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select lives_ok($$ select public.delete_gift(current_setting('test.g3')::uuid) $$, 'sender can still delete own gift');
reset role;
select is((select count(*)::int from public.gift_boxes where id = current_setting('test.g3')::uuid), 0, 'delete_gift removes box');
select is((select count(*)::int from public.gift_box_contents where box_id = current_setting('test.g3')::uuid), 0,
          'delete_gift removes contents');

-- 받는 사람 삭제 -------------------------------------------------------------------------
select lives_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-0000000000b1' $$, 'recipient deletion runs');
select is((select count(*)::int from public.gift_boxes where id = current_setting('test.g4')::uuid), 0, 'box to deleted recipient is gone');
select is((select count(*)::int from public.gift_box_contents where box_id = current_setting('test.g4')::uuid), 0,
          'contents to deleted recipient are gone');

-- 그룹을 만든 사람 삭제 ------------------------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from public.groups where id = '20000000-0000-0000-0000-0000000000f1'), 1, 'group survives creator deletion');
select is((select created_by from public.groups where id = '20000000-0000-0000-0000-0000000000f1'), null, 'created_by cleared');
select is((select count(*)::int from public.group_members where group_id = '20000000-0000-0000-0000-0000000000f1'), 1, 'other member stays');
select is((select count(*)::int from public.group_members where user_id = '00000000-0000-0000-0000-0000000000c1'), 0, 'creator membership removed');

-- 마지막 멤버가 지워지면 그룹도 지워진다 --------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000e1';
select is((select count(*)::int from public.groups where id = '20000000-0000-0000-0000-0000000000f1'), 0, 'group gone with last member');

delete from auth.users where id = '00000000-0000-0000-0000-0000000000d1';
select is((select count(*)::int from public.groups where id = '20000000-0000-0000-0000-0000000000d1'), 0,
          'group gone when its creator was the only member');
select is((select count(*)::int from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000d1'), 0,
          'boxes of that group are gone');

-- 모두 마니또 그룹에서 멤버 하나가 빠져도 다른 멤버의 입장 상자는 남는다 -------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f3';
select is((select count(*)::int from public.groups where id = '20000000-0000-0000-0000-0000000000f2'), 1, 'all-manito group stays');
select set_eq($$ select c.sender_id from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
                  where b.group_id = '20000000-0000-0000-0000-0000000000f2' $$,
              array['00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f4']::uuid[],
              'other all-manito members keep their boxes');

-- 그룹을 통째로 지워도(멤버·상자 cascade) 트리거끼리 에러나 재귀가 없다 ---------------------
select lives_ok($$ delete from public.groups where id = '20000000-0000-0000-0000-0000000000f2' $$, 'group delete runs');
select is((select count(*)::int from public.group_members where group_id = '20000000-0000-0000-0000-0000000000f2')
          + (select count(*)::int from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000f2'),
          0, 'group delete removes members and boxes');

-- 전체 사용자 삭제(BE-14 purge) 뒤 그룹이 하나도 남지 않는다 ---------------------------------
select lives_ok($$ delete from auth.users $$, 'purge runs');
select is((select count(*)::int from public.groups), 0, 'no groups after purge');
select is((select count(*)::int from public.gift_boxes), 0, 'no gift boxes after purge');

-- 트리거 함수는 클라이언트가 부를 수 없다 ------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.delete_box_with_contents()', 'execute'),
          'authenticated cannot execute delete_box_with_contents');
select ok(not has_function_privilege('anon', 'public.delete_box_with_contents()', 'execute'),
          'anon cannot execute delete_box_with_contents');
select ok(not has_function_privilege('authenticated', 'public.delete_empty_group()', 'execute'),
          'authenticated cannot execute delete_empty_group');

select * from finish();
rollback;
