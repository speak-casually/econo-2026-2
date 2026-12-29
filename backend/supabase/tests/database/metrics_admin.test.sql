-- BE-13 지표와 관리자 기능: 관리자만, 지표 분자·분모, 신고 묶음, 카드 숨김, 프로필 초기화
begin;
select plan(58);

-- 개발 DB에 남은 데이터가 지표에 섞이지 않게 비운다(롤백되므로 안전하다)
delete from public.groups;
delete from auth.users;

-- a·b: 일반 그룹 g1, c·d: 모두 마니또 그룹 g2. 가입자 4명, 홈 방문 a·b·c, 카드 a·b
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local');
insert into public.profiles (id, nickname, avatar_path) values
  ('00000000-0000-0000-0000-00000000000a', '에이', '00000000-0000-0000-0000-00000000000a/a.png'),
  ('00000000-0000-0000-0000-00000000000b', '비', null),
  ('00000000-0000-0000-0000-00000000000c', '씨', null),
  ('00000000-0000-0000-0000-00000000000d', '디', null);
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at, first_home_visit_at) values
  ('00000000-0000-0000-0000-00000000000a', now(), now(), now()),
  ('00000000-0000-0000-0000-00000000000b', now(), now(), now()),
  ('00000000-0000-0000-0000-00000000000c', now(), now(), now()),
  ('00000000-0000-0000-0000-00000000000d', now(), now(), null);
insert into public.groups (id, name, all_manito, created_by) values
  ('20000000-0000-0000-0000-000000000001', '일반', false, '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000002', '모두', true, '00000000-0000-0000-0000-00000000000c');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000c'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000d');
insert into public.tree_cards (id, group_id, house_id, user_id, template, letter) values
  ('10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 't1', repeat('가', 60)),
  ('10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 't1', '비의 카드');
update public.app_config set service_open_at = now() - interval '10 days',
                             open_at = now() - interval '1 hour',
                             tree_deadline_at = now() + interval '1 day';

-- 일반 사용자 -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select * from public.admin_metrics() $$, 'P0001', 'forbidden', 'user: admin_metrics forbidden');
select throws_ok($$ select * from public.admin_list_reports() $$, 'P0001', 'forbidden', 'user: admin_list_reports forbidden');
select throws_ok($$ select public.admin_set_card_hidden('10000000-0000-0000-0000-00000000000a', true) $$, 'P0001', 'forbidden', 'user: admin_set_card_hidden forbidden');
select throws_ok($$ select public.admin_reset_profile('00000000-0000-0000-0000-00000000000b') $$, 'P0001', 'forbidden', 'user: admin_reset_profile forbidden');
select throws_ok($$ select * from public.admin_group_status() $$, 'P0001', 'forbidden', 'user: admin_group_status forbidden');
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.admin_metrics() $$, '42501', null, 'anon cannot call admin functions');

-- 관리자: 지표 ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);

create temp table m on commit drop as select * from public.admin_metrics();
grant select on m to authenticated;
select is((select numerator || '/' || denominator from m where metric = 'card_rate'), '2/3', 'card_rate 2/3');
select is((select count(*)::int from m where basis = 'B'), 10, 'all rows basis B');
select is((select count(*)::int from m where metric like '%\_normal'), 4, 'four normal rows');
select is((select count(*)::int from m where metric like '%\_all\_manito'), 4, 'four all-manito rows');
select is((select numerator || '/' || denominator from m where metric = 'group_join_rate'), '4/4', 'group_join_rate 4/4');
select is((select numerator || '/' || denominator from m where metric = 'gift_sent_rate_normal'), '0/2', 'nobody sent yet: normal');
select is((select numerator || '/' || denominator from m where metric = 'groups_all_sent_normal'), '0/1', 'groups_all_sent normal denominator 1');
select is((select numerator || '/' || denominator from m where metric = 'groups_all_sent_all_manito'), '0/1', 'groups_all_sent all-manito denominator 1');

-- g1: a만 보냄 → 0, 둘 다 보냄 → 1. g2(모두 마니또): c만 보냄
reset role;
-- 회차 id를 그룹 id와 같게 둔다
insert into public.gift_rounds (id, group_id, open_at) select id, id, now() - interval '1 hour' from public.groups where id::text like '20000000-%';
insert into public.gift_boxes (id, group_id, round_id, recipient_id, kind, box_color, ribbon_color) values
  ('30000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'designated', 'red', 'gold'),
  ('30000000-0000-0000-0000-0000000000cc', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', null, 'manito', 'red', 'gold');
insert into public.gift_box_contents (box_id, sender_id, letter) values
  ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'a→b'),
  ('30000000-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-00000000000c', 'c 마니또');
set local role authenticated;
create temp table m1 on commit drop as select * from public.admin_metrics();
grant select on m1 to authenticated;
select is((select numerator || '/' || denominator from m1 where metric = 'groups_all_sent_normal'), '0/1', 'one sender of two: groups_all_sent numerator 0');
select is((select numerator || '/' || denominator from m1 where metric = 'gift_sent_rate_normal'), '1/2', 'gift_sent_rate normal 1/2');
select is((select numerator || '/' || denominator from m1 where metric = 'gift_sent_rate_all_manito'), '1/2', 'gift_sent_rate all-manito 1/2');
select is((select numerator || '/' || denominator from m1 where metric = 'groups_all_sent_all_manito'), '0/1', 'all-manito group with one sender: 0');

reset role;
insert into public.gift_boxes (id, group_id, round_id, recipient_id, kind, box_color, ribbon_color) values
  ('30000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'designated', 'blue', 'gold');
insert into public.gift_box_contents (box_id, sender_id, letter) values
  ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'b→a');
set local role authenticated;
create temp table m2 on commit drop as select * from public.admin_metrics();
grant select on m2 to authenticated;
select is((select numerator || '/' || denominator from m2 where metric = 'groups_all_sent_normal'), '1/1', 'both sent: groups_all_sent numerator 1');
select is((select numerator || '/' || denominator from m2 where metric = 'groups_all_sent_all_manito'), '0/1', 'all-manito row independent of normal');
select is((select numerator || '/' || denominator from m2 where metric = 'groups_all_received_normal'), '0/1', 'before draw: all_received 0');

-- 추첨 후 g1은 모두 받음
reset role;
insert into public.draws (round_id, group_id, seed) values ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1);
set local role authenticated;
select is((select numerator || '/' || denominator from public.admin_metrics() where metric = 'groups_all_received_normal'), '1/1', 'after draw all received: 1');
select is((select numerator || '/' || denominator from public.admin_metrics() where metric = 'groups_all_received_all_manito'), '0/1', 'undrawn all-manito group not counted');

-- 개봉률: 마감(걸기 마감) 안에 연 사람만
select is((select numerator || '/' || denominator from public.admin_metrics() where metric = 'open_rate_normal'), '0/2', 'nobody opened');
reset role;
update public.gift_boxes set opened_at = now() where id = '30000000-0000-0000-0000-00000000000a';
update public.gift_boxes set opened_at = (select tree_deadline_at from public.app_config) + interval '1 minute'
 where id = '30000000-0000-0000-0000-00000000000b';
set local role authenticated;
select is((select numerator || '/' || denominator from public.admin_metrics() where metric = 'open_rate_normal'), '1/2', 'open after cutoff not counted');
select is((select numerator || '/' || denominator from public.admin_metrics() where metric = 'open_rate_all_manito'), '0/2', 'open_rate all-manito separate');

-- 신고 목록 ---------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', true);  -- 쓰기 횟수 제한이 관리자 id를 세지 않게
-- 카드는 같은 그룹의 멤버만 신고하므로, c·d를 신고하는 동안만 g1에 넣는다
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d');
insert into public.reports (reporter_id, target_type, target_id, reason, created_at) values
  ('00000000-0000-0000-0000-00000000000c', 'card', '10000000-0000-0000-0000-00000000000a', 'spam', now() - interval '2 hours'),
  ('00000000-0000-0000-0000-00000000000d', 'card', '10000000-0000-0000-0000-00000000000a', 'abuse', now() - interval '1 hour'),
  ('00000000-0000-0000-0000-00000000000b', 'card', '10000000-0000-0000-0000-00000000000a', 'spam', now()),
  ('00000000-0000-0000-0000-00000000000a', 'profile', '00000000-0000-0000-0000-00000000000d', 'abuse', now()),
  ('00000000-0000-0000-0000-00000000000a', 'gift', '30000000-0000-0000-0000-00000000000b', 'other', now());
delete from public.group_members where group_id = '20000000-0000-0000-0000-000000000001'
  and user_id in ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000d');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);
create temp table rp on commit drop as select * from public.admin_list_reports();
grant select on rp to authenticated;
select is((select count(*)::int from rp), 3, 'one row per target');
select is((select target_type from rp limit 1), 'card', 'most reported first');
select is((select report_count from rp where target_type = 'card'), 3, 'card report_count counts every report');
select is((select reason_counts from rp where target_type = 'card'), '{"spam":2,"abuse":1}'::jsonb, 'reason_counts by reason');
select is((select (last_reported_at - first_reported_at) >= interval '119 minutes' from rp where target_type = 'card'), true, 'first/last times');
select is((select preview from rp where target_type = 'card'), repeat('가', 50), 'card preview is first 50 chars');
select is((select preview from rp where target_type = 'profile'), '디', 'profile preview is nickname');
select is((select preview from rp where target_type = 'gift'), '30000000-0000-0000-0000-00000000000b', 'gift preview is box id');

-- 카드 숨김 ---------------------------------------------------------------------------------
select lives_ok($$ select public.admin_set_card_hidden('10000000-0000-0000-0000-00000000000a', true) $$, 'admin hides card');
select throws_ok($$ select public.admin_set_card_hidden('10000000-0000-0000-0000-00000000000a', null) $$, 'P0001', 'invalid_hidden', 'null hidden rejected, card stays hidden');
select is((select hidden from public.admin_list_reports() where target_type = 'card'), true, 'list shows hidden');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.tree_cards where id = '10000000-0000-0000-0000-00000000000a'), 0, 'member cannot see hidden card');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select public.admin_set_card_hidden('10000000-0000-0000-0000-00000000000a', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.tree_cards where id = '10000000-0000-0000-0000-00000000000a'), 1, 'member sees card after unhide');

-- 프로필 초기화 ------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select lives_ok($$ select public.admin_reset_profile('00000000-0000-0000-0000-00000000000a') $$, 'admin resets profile');
select is((select nickname from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), '숨김 사용자', 'nickname reset');
select is((select avatar_path from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), null, 'avatar cleared');
select throws_ok($$ select public.admin_reset_profile('00000000-0000-0000-0000-0000000000ff') $$, 'P0001', 'target_not_found', 'admin reset of unknown user fails');

select is((select hidden from public.admin_list_reports() where target_type = 'profile'), false, 'reported profile not hidden before reset');
select lives_ok($$ select public.admin_reset_profile('00000000-0000-0000-0000-00000000000d') $$, 'admin resets reported profile');
select is((select hidden from public.admin_list_reports() where target_type = 'profile'),
          true, 'reset profile shows hidden');

-- 사용자는 '숨김 사용자'를 고를 수 없다 (스스로 처리된 것처럼 보이는 것을 막는다)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ update public.profiles set nickname = '숨김 사용자' where id = auth.uid() $$, 'P0001', 'nickname_reserved', 'user cannot take reserved nickname');
reset role;
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), '숨김 사용자') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname rejected on insert too');
-- 앞뒤 공백을 붙여도 화면에서는 같은 이름으로 보이므로 막는다 (전각 공백·탭 포함)
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), ' 숨김 사용자 ') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname with leading/trailing spaces rejected');
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), E'\u3000숨김 사용자\t') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname with full-width space and tab rejected');
-- 가운데 공백을 늘리거나 보이지 않는 문자를 끼워도 같은 이름으로 보이므로 막는다
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), '숨김  사용자') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname with doubled inner space rejected');
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), E'숨김\u3164사용자') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname with hangul filler rejected');
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), E'숨김 \u200b사용자\ufeff') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname with zero-width characters rejected');
select throws_ok($$ insert into public.profiles (id, nickname) values (gen_random_uuid(), E'숨김\u00a0사용자') $$,
                 'P0001', 'nickname_reserved', 'reserved nickname with no-break space rejected');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'f1@test.local');
select lives_ok($$ insert into public.profiles (id, nickname) values ('00000000-0000-0000-0000-0000000000f1', '숨김 사용자2') $$,
                 'a different nickname that only contains the reserved one is allowed');

-- 대시보드 SQL 편집기(postgres, SET ROLE 없음, JWT 없음)에서도 부를 수 있다
select set_config('request.jwt.claims', '', true);
select lives_ok($$ select * from public.admin_metrics() $$, 'SQL editor session can call admin_metrics');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);

-- 그룹 현황 ---------------------------------------------------------------------------------
select is((select row(name, member_count, box_count, manito_count, drawn_at is not null)::text
             from public.admin_group_status() where group_id = '20000000-0000-0000-0000-000000000001'),
          '(일반,2,2,0,t)', 'group status normal');
select is((select row(name, member_count, box_count, manito_count, drawn_at is null)::text
             from public.admin_group_status() where group_id = '20000000-0000-0000-0000-000000000002'),
          '(모두,2,1,1,t)', 'group status all-manito undrawn');

select * from finish();
rollback;
