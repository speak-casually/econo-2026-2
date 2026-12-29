-- BE-02 개봉 전 잠금: 그룹·선물 테이블과 읽기 권한
begin;
select plan(26);

-- 준비 (기본 역할 postgres): a 보낸 사람, b 받는 사람, c 같은 그룹, d 그룹 밖
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local');

-- 멤버·받는 사람·보낸 사람은 profiles를 가리킨다 (FE가 group_members에 profiles를 붙여 조회하므로)
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'),
  ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨'),
  ('00000000-0000-0000-0000-00000000000d', '디');

insert into public.groups (id, name, all_manito, created_by) values
  ('20000000-0000-0000-0000-000000000001', '우리 반', false, '00000000-0000-0000-0000-00000000000a');

insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c');

-- 회차 id를 그룹 id와 같게 둔다
insert into public.gift_rounds (id, group_id, open_at) select id, id, now() + interval '2 days' from public.groups where id::text like '20000000-%';

insert into public.gift_boxes (id, group_id, round_id, recipient_id, kind, box_color, ribbon_color) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-00000000000b', 'designated', 'red', 'gold');

insert into public.gift_box_contents (box_id, sender_id, letter) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '메리 크리스마스');

-- 제약은 속 없는 상자에 넣어 본다 (이미 속이 있는 상자면 PK 충돌과 헷갈린다)
insert into public.gift_boxes (id, group_id, round_id, recipient_id, kind, box_color, ribbon_color) values
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-00000000000c', 'designated', 'red', 'gold');

select throws_ok(
  $$ insert into public.gift_box_contents (box_id, sender_id) values
     ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a') $$,
  '23514', null, 'contents with no letter, photo or music rejected');
select throws_ok(
  $$ insert into public.gift_box_contents (box_id, sender_id, letter, photo_paths) values
     ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', '편지', '{""}') $$,
  '23514', null, 'empty string photo path rejected');
select throws_ok(
  $$ insert into public.gift_box_contents (box_id, sender_id, letter, photo_paths) values
     ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', '편지', '{NULL}') $$,
  '23514', null, 'null photo path rejected');
select throws_ok(
  $$ insert into public.gift_box_contents (box_id, sender_id, letter) values
     ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', E'\n\t　') $$,
  '23514', null, 'whitespace-only letter rejected');

delete from public.gift_boxes where id = '30000000-0000-0000-0000-000000000002';

-- 제약: 공백(탭·전각 공백 포함)만 있는 그룹 이름은 거부
select throws_ok(
  $$ insert into public.groups (name, created_by) values (E'\t', '00000000-0000-0000-0000-00000000000a') $$,
  '23514', null, 'tab-only group name rejected');
select throws_ok(
  $$ insert into public.groups (name, created_by) values ('　　', '00000000-0000-0000-0000-00000000000a') $$,
  '23514', null, 'full-width-space-only group name rejected');

-- 비로그인
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.groups), 0, 'anon sees no groups');
select is((select count(*)::int from public.gift_boxes), 0, 'anon sees no boxes');
select is((select count(*)::int from public.group_members), 0, 'anon sees no members');
select is((select count(*)::int from public.gift_box_contents), 0, 'anon sees no contents');
select throws_ok(
  $$ select public.is_group_member('20000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anon cannot call is_group_member');

-- d (그룹 밖)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_boxes), 0, 'non-member sees no boxes');
select is((select count(*)::int from public.groups), 0, 'non-member sees no groups');
select is((select count(*)::int from public.group_members), 0, 'non-member sees no members');
select is((select count(*)::int from public.gift_box_contents), 0, 'non-member sees no contents');

-- c (같은 그룹)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_boxes), 1, 'member sees exterior');
select is((select count(*)::int from public.group_members), 3, 'member sees all members of the group');
select is((select count(*)::int from public.gift_box_contents), 0, 'other member never sees contents');

-- b (받는 사람), 개봉 전
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_box_contents), 0, 'recipient cannot see contents before open');

-- a (보낸 사람)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_box_contents), 1, 'sender always sees contents');
select throws_ok(
  $$ insert into public.gift_boxes (group_id, round_id, recipient_id, kind, box_color, ribbon_color) values
     ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'designated', 'red', 'gold') $$,
  '42501', null, 'client cannot insert boxes directly');
select throws_ok(
  $$ update public.gift_box_contents set letter = '바꿈' $$,
  '42501', null, 'client cannot update contents directly');
select throws_ok(
  $$ delete from public.gift_box_contents $$,
  '42501', null, 'client cannot delete contents directly');

-- 개봉 시각을 과거로 옮긴다
reset role;
update public.gift_rounds set open_at = now() - interval '1 second';
set local role authenticated;

-- b, 개봉 후
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select letter from public.gift_box_contents), '메리 크리스마스', 'recipient sees contents after open');

-- c, 개봉 후
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_box_contents), 0, 'other member still cannot see contents after open');

-- a, 개봉 후
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_box_contents), 1, 'sender still sees contents after open');

select * from finish();
rollback;
