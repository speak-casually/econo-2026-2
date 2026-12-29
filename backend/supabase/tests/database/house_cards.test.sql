-- 집에 거는 카드: 그룹 멤버만 읽고, 친구 집마다 하루 한 장
begin;
select plan(28);

-- 지표를 셀 때 개발 DB의 데이터가 섞이지 않게 비운다(롤백되므로 안전하다)
delete from public.groups;
delete from auth.users;

-- g1: a·b·c, g2: a·b·d. f는 어느 그룹에도 없다.
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, x || '@test.local' from unnest(array['a','b','c','d','f']) x;
insert into public.profiles (id, nickname)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, '사람' || x from unnest(array['a','b','c','d','f']) x;
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at, first_home_visit_at)
  select id, now(), now(), now() from public.profiles;
insert into public.groups (id, name) values
  ('20000000-0000-0000-0000-000000000001', '하나'), ('20000000-0000-0000-0000-000000000002', '둘');
insert into public.group_members (group_id, user_id)
  select '20000000-0000-0000-0000-000000000001'::uuid, ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c']) x
  union all
  select '20000000-0000-0000-0000-000000000002'::uuid, ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','d']) x;
update public.app_config set service_open_at = now() - interval '1 day', tree_deadline_at = now() + interval '1 day',
                             react_deadline_at = now() + interval '1 day', open_at = now() + interval '1 day';

-- a가 건다 ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'tree', '하나의 비에게') $$, 'hangs at a friend''s house');
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'tree', '하나의 씨에게') $$, 'and at another house');
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'tree', '둘의 비에게') $$, 'and at the same friend in another group');
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'tree', '두 번째') $$, '23505', null, 'second card at one house on one day rejected');
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'tree', '나에게') $$, '23514', null, 'own house rejected');
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d', 'tree', '다른 그룹 사람') $$, '23503', null, 'house of someone outside the group rejected');
select throws_ok($$ insert into public.tree_cards (template, letter) values ('tree', '집 없음') $$, '42501', null, 'card without a house rejected');
select throws_ok($$ update public.tree_cards set house_id = '00000000-0000-0000-0000-00000000000c' $$, '42501', null, 'cannot move a card to another house');
select throws_ok($$ update public.tree_cards set group_id = '20000000-0000-0000-0000-000000000002' $$, '42501', null, 'cannot move a card to another group');
select throws_ok($$ insert into public.tree_cards (group_id, house_id, user_id, template, letter) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'tree', '사칭') $$,
  '42501', null, 'cannot hang as someone else');

-- 읽기: 개봉 전이라도 멤버는 바로, 멤버가 아니면 0장 ---------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.tree_cards), 2, 'member reads every card of the group at once, before open_at');
select is((select count(*)::int from public.tree_cards where letter = '둘의 비에게'), 0, 'and none of the other group');
select lives_ok($$ insert into public.card_likes (card_id) select id from public.tree_cards where letter = '하나의 비에게' $$, 'member likes a card at a friend''s house');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) select 'card', id, 'abuse' from public.tree_cards where letter = '하나의 비에게' $$, 'member reports a card');
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'tree', '남의 그룹') $$, '42501', null, 'cannot hang in a group I am not in');

reset role;
select id as card_id from public.tree_cards where letter = '하나의 비에게' \gset
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated"}', true);
select is((select count(*)::int from public.tree_cards), 0, 'outsider reads no card');
select is((select count(*)::int from public.tree_cards where id = :'card_id'), 0, 'outsider reads no card by id');
select throws_ok(format($$ insert into public.card_likes (card_id) values (%L) $$, :'card_id'), '42501', null, 'outsider cannot like by id');
select throws_ok(format($$ insert into public.reports (target_type, target_id, reason) values ('card', %L, 'abuse') $$, :'card_id'),
  'P0001', 'target_not_found', 'reporting a card of another group looks like a missing card');
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.tree_cards), 0, 'signed out reads no card');

-- 관리자는 멤버가 아니어도 읽는다. 지표는 카드 수(3)가 아니라 건 사람 수(1)를 센다
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((select count(*)::int from public.tree_cards), 3, 'admin reads every card');
select is((select numerator || '/' || denominator from public.admin_metrics() where metric = 'card_rate'), '1/5', 'card_rate counts people, not cards');
select hasnt_function('public', 'random_tree_cards', 'the public random list is gone');

-- 고치기와 지우기는 쓴 사람만 ---------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select results_eq($$ with d as (delete from public.tree_cards returning 1) select count(*)::int from d $$, $$ values (0) $$, 'house owner cannot take a card down');
select results_eq($$ with u as (update public.tree_cards set letter = '바꿔치기' returning 1) select count(*)::int from u $$, $$ values (0) $$, 'house owner cannot edit a card');

-- 멤버가 사라지면 그 그룹에서 쓴 카드와 받은 카드만 지워진다 -----------------------------------
reset role;
delete from public.group_members where group_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000c';
select is((select count(*)::int from public.tree_cards where letter = '하나의 씨에게'), 0, 'cards at a gone member''s house go');
delete from public.group_members where group_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.tree_cards where group_id = '20000000-0000-0000-0000-000000000001'), 0, 'cards a gone member wrote go');
select is((select count(*)::int from public.tree_cards), 1, 'the other group keeps its card');

select * from finish();
rollback;
