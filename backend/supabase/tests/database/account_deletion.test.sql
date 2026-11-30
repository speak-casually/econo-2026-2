-- 계정 삭제(삭제 요청 수동 처리, 정책 §7) 때 연쇄 삭제가 남기는 것
-- 1) 보낸 사람이 지워지면 그 사람이 보낸 상자는 겉까지 사라진다(내용 없는 빈 상자가 남지 않는다)
-- 2) 그룹을 만든 사람이 지워져도 그룹과 다른 멤버는 남는다(방장 권한이 없으므로)
begin;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'creator@test.local'),
  ('00000000-0000-0000-0000-0000000000a1', 'sender@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'recipient@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000000c1', '만든이'),
  ('00000000-0000-0000-0000-0000000000a1', '보낸이'),
  ('00000000-0000-0000-0000-0000000000b1', '받는이');
insert into public.groups (id, name, created_by) values
  ('20000000-0000-0000-0000-0000000000f1', '실험', '00000000-0000-0000-0000-0000000000c1');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1');

-- 보낸이 → 받는이 지정 선물, 보낸이의 마니또, 받는이 → 만든이 지정 선물(지워지지 않아야 할 것)
select public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'designated',
  '00000000-0000-0000-0000-0000000000b1', '{"box_color":"red","ribbon_color":"gold","letter":"지정"}');
select public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter":"마니또"}');
select public._insert_gift_box('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', 'designated',
  '00000000-0000-0000-0000-0000000000c1', '{"box_color":"blue","ribbon_color":"gold","letter":"남을 선물"}');

-- 보낸 사람 삭제 -------------------------------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select is((select count(*)::int from public.gift_boxes b
            where b.group_id = '20000000-0000-0000-0000-0000000000f1'
              and not exists (select 1 from public.gift_box_contents c where c.box_id = b.id)),
          0, 'no box without contents after sender deleted');
select is((select count(*)::int from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000f1' and kind = 'manito'),
          0, 'deleted sender manito box is gone (will not be drawn)');
select is((select count(*)::int from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000f1'),
          1, 'other people gifts stay');

-- 보낸 사람이 직접 지우는 경로(delete_gift)도 그대로 된다
reset role;
update public.app_config set service_open_at = now() - interval '1 day';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select lives_ok($$ select public.delete_gift((select id from public.gift_boxes where group_id = '20000000-0000-0000-0000-0000000000f1')) $$,
  'sender can still delete own gift');
reset role;
select is((select count(*)::int from public.gift_box_contents c join public.gift_boxes b on b.id = c.box_id
            where b.group_id = '20000000-0000-0000-0000-0000000000f1'), 0, 'delete_gift removes box and contents');

-- 그룹을 만든 사람 삭제 ------------------------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from public.groups where id = '20000000-0000-0000-0000-0000000000f1'), 1, 'group survives creator deletion');
select is((select created_by from public.groups where id = '20000000-0000-0000-0000-0000000000f1'), null, 'created_by cleared');
select is((select count(*)::int from public.group_members where group_id = '20000000-0000-0000-0000-0000000000f1'), 1, 'other member stays');
select is((select count(*)::int from public.group_members where user_id = '00000000-0000-0000-0000-0000000000c1'), 0, 'creator membership removed');

select * from finish();
rollback;
