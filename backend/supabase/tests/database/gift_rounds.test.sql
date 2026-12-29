-- 그룹장이 정하는 개봉일과 회차
begin;
select plan(59);

-- a: 만든 사람, b·c: 멤버, d: 나중에 들어오는 사람, e: 다른 그룹의 그룹장, f: 그룹 밖
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, x || '@test.local' from unnest(array['a','b','c','d','e','f']) x;
insert into public.profiles (id, nickname)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, '사람' || x from unnest(array['a','b','c','d','e','f']) x;
insert into public.groups (id, name, created_by) values
  ('20000000-0000-0000-0000-000000000001', '하나', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000002', '둘', '00000000-0000-0000-0000-00000000000e');
insert into public.group_members (group_id, user_id, joined_at)
  select '20000000-0000-0000-0000-000000000001'::uuid, ('00000000-0000-0000-0000-00000000000' || x)::uuid, now() - n * interval '1 day'
    from (values ('a', 10), ('b', 20), ('c', 30)) v(x, n)
  union all
  select '20000000-0000-0000-0000-000000000002'::uuid, ('00000000-0000-0000-0000-00000000000' || x)::uuid, now() - interval '10 days'
    from unnest(array['e','b']) x;
-- 옛 전체 시각은 모두 지났다. 이제 아무것도 막지 않아야 한다.
update public.app_config set service_open_at = now() - interval '9 days', deadline_at = now() - interval '8 days',
  open_at = now() - interval '7 days', tree_deadline_at = now() - interval '6 days', react_deadline_at = now() - interval '5 days';

create function pg_temp.as_user(x text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-00000000000%s","role":"authenticated"}', x), true) $$;
create function pg_temp.g(n int) returns uuid language sql immutable as $$ select ('20000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000000000' || x)::uuid $$;
create function pg_temp.give(g int, x text, letter text) returns uuid language sql as $$
  select public.place_gift(pg_temp.g(g), case when x is null then 'manito' else 'designated' end, pg_temp.u(x),
    jsonb_build_object('box_color', 'red', 'ribbon_color', 'gold', 'letter', letter)) $$;

-- 그룹장 ----------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('b');
select is(public.group_leader(pg_temp.g(1)), pg_temp.u('a'), 'the creator leads, though others joined earlier');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '1 day') $$, 'P0001', 'not_leader', 'a member cannot set the date');
select pg_temp.as_user('f');
select is(public.group_leader(pg_temp.g(1)), null, 'an outsider learns no leader');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '1 day') $$, 'P0001', 'not_leader', 'nor sets a date');
select pg_temp.as_user('e');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '1 day') $$, 'P0001', 'not_leader', 'nor does the leader of another group');

-- 개봉일 없음 -------------------------------------------------------------------------------
select pg_temp.as_user('a');
select throws_ok($$ select pg_temp.give(1, 'b', '일러요') $$, 'P0001', 'no_open_date', 'no gift before a date is set');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), null) $$, 'P0001', 'invalid_open_date', 'null date rejected');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '9 minutes 59 seconds') $$, 'P0001', 'invalid_open_date', 'under ten minutes rejected');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '1 year 1 second') $$, 'P0001', 'invalid_open_date', 'over a year rejected');
select throws_ok($$ insert into public.gift_rounds (group_id, open_at) values (pg_temp.g(1), now() + interval '1 day') $$, '42501', null, 'no direct insert');

-- 준비 중 -----------------------------------------------------------------------------------
select set_config('test.r1', public.set_open_date(pg_temp.g(1), now() + interval '10 minutes')::text, true);
select is((select open_at from public.gift_rounds where id = current_setting('test.r1')::uuid), now() + interval '10 minutes', 'initial date can be 10 minutes away');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '3 days') $$, 'P0001', 'not_opened_yet', 'a next date is refused while this round is shut');
select is(public.set_open_date(pg_temp.g(1), now() + interval '3 days', current_setting('test.r1')::uuid)::text, current_setting('test.r1'), 'a new date moves the same round');
select throws_ok($$ update public.gift_rounds set open_at = now() $$, '42501', null, 'no direct update');
select results_eq($$ select open_at from public.gift_rounds $$, $$ values (now() + interval '3 days') $$, 'one round, at the new date');
select is((select open_at from public.get_invite((select invite_code from public.groups where id = pg_temp.g(1)))), now() + interval '3 days', 'the invite tells the date');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '23 hours 59 minutes 59 seconds', current_setting('test.r1')::uuid) $$, 'P0001', 'open_date_too_soon', 'pulling earlier under 24 hours is refused');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() - interval '1 second', current_setting('test.r1')::uuid) $$, 'P0001', 'invalid_open_date', 'moving to a past date is invalid_open_date');
select is(public.set_open_date(pg_temp.g(1), now() + interval '24 hours', current_setting('test.r1')::uuid)::text, current_setting('test.r1'), 'pulling earlier to exact 24 hours succeeds');
reset role;
update public.gift_rounds set open_at = now() + interval '12 hours' where id = current_setting('test.r1')::uuid;
set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '6 hours', current_setting('test.r1')::uuid) $$, 'P0001', 'open_date_too_soon', 'under 24 hours left, pulling earlier is refused');
select is(public.set_open_date(pg_temp.g(1), now() + interval '18 hours', current_setting('test.r1')::uuid)::text, current_setting('test.r1'), 'under 24 hours left, pushing later within 24 hours succeeds');
select is((select open_at from public.gift_rounds where id = current_setting('test.r1')::uuid), now() + interval '18 hours', 'open_at moved to 18 hours away');
select set_config('test.b1', pg_temp.give(1, 'b', '비에게')::text, true);
select set_config('test.m1', pg_temp.give(1, null, '마니또')::text, true);
select throws_ok($$ select public.draw_round(current_setting('test.r1')::uuid) $$, 'P0001', 'not_opened_yet', 'no draw before the date');
select pg_temp.as_user('e');
select is((select count(*)::int from public.gift_rounds), 0, 'another group reads no round');
select lives_ok($$ select public.set_open_date(pg_temp.g(2), now() + interval '30 days') $$, 'another group has its own date');
select set_config('test.b2', pg_temp.give(2, 'b', '둘의 비에게')::text, true);

-- 첫 그룹만 열린다 ------------------------------------------------------------------------------
reset role;
update public.gift_rounds set open_at = now() + interval '1 second' where group_id = pg_temp.g(1);
set local role authenticated;
select pg_temp.as_user('b');
select throws_ok($$ select public.open_gift(current_setting('test.b1')::uuid) $$, 'P0001', 'not_opened_yet', 'a second early stays shut');
select pg_temp.as_user('a');
select lives_ok($$ select public.update_gift(current_setting('test.b1')::uuid, '{"box_color":"red","ribbon_color":"gold","letter":"고친 편지"}') $$, 'and can still be edited');
reset role;
update public.gift_rounds set open_at = now() where group_id = pg_temp.g(1);
-- d는 열린 뒤 들어온다
insert into public.group_members (group_id, user_id) values (pg_temp.g(1), pg_temp.u('d'));
set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$ select pg_temp.give(1, 'c', '늦음') $$, 'P0001', 'deadline_passed', 'on the date no gift can be placed');
select throws_ok($$ select public.update_gift(current_setting('test.b1')::uuid, '{"box_color":"red","ribbon_color":"gold","letter":"늦음"}') $$, 'P0001', 'deadline_passed', 'nor edited');
select throws_ok($$ select public.delete_gift(current_setting('test.b1')::uuid) $$, 'P0001', 'deadline_passed', 'nor deleted');
select pg_temp.as_user('b');
select is(public.open_gift(current_setting('test.b1')::uuid) ->> 'letter', '고친 편지', 'its gift opens');
select throws_ok($$ select public.open_gift(current_setting('test.b2')::uuid) $$, 'P0001', 'not_opened_yet', 'the other group''s does not');
select is((select count(*)::int from public.gift_box_contents where box_id = current_setting('test.b2')::uuid), 0, 'and its contents stay hidden');

-- 파일: 개봉 전에 지워 둔 이름으로 개봉 뒤에 다른 사진을 올릴 수 없다
reset role;
update public.gift_box_contents set photo_paths = array['00000000-0000-0000-0000-00000000000a/p.jpg'] where box_id = current_setting('test.b1')::uuid;
update public.gift_boxes set faces = '{"front":"11111111-1111-4111-8111-111111111111.png"}' where id = current_setting('test.b1')::uuid;
set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('gift-photos', '00000000-0000-0000-0000-00000000000a/p.jpg', '00000000-0000-0000-0000-00000000000a') $$, '42501', null, 'no new photo under an opened gift''s name');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('gift-faces', '11111111-1111-4111-8111-111111111111.png', '00000000-0000-0000-0000-00000000000a', '{"mimetype":"image/png","size":1000}') $$, '42501', null, 'nor a new drawing');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('gift-photos', '00000000-0000-0000-0000-00000000000a/new.jpg', '00000000-0000-0000-0000-00000000000a') $$, 'a new name is fine');

-- 추첨 ------------------------------------------------------------------------------------
select pg_temp.as_user('f');
select throws_ok($$ select public.draw_round(current_setting('test.r1')::uuid) $$, 'P0001', 'not_member', 'an outsider cannot draw');
select pg_temp.as_user('d');
select lives_ok($$ select public.draw_round(current_setting('test.r1')::uuid) $$, 'any member draws by coming in');
select is((select recipient_id from public.gift_boxes where id = current_setting('test.m1')::uuid), pg_temp.u('c'), 'the manito goes to who was there, not to who joined after');
select lives_ok($$ select public.draw_round(current_setting('test.r1')::uuid) $$, 'drawing again is fine');
select is((select count(*)::int from public.draws), 1, 'and changes nothing');

-- 다음 회차 -------------------------------------------------------------------------------
reset role;
update public.gift_rounds set open_at = now() - interval '1 day' where group_id = pg_temp.g(1);
set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '5 days', current_setting('test.r1')::uuid) $$, 'P0001', 'already_opened', 'moving a round that opened meanwhile starts no new one');
select set_config('test.r2', public.set_open_date(pg_temp.g(1), now() + interval '5 days')::text, true);
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '9 days', current_setting('test.r1')::uuid) $$, 'P0001', 'already_opened', 'an old round''s id does not move the new one');
select isnt(current_setting('test.r2'), current_setting('test.r1'), 'after opening, a date starts a new round');
select set_config('test.b3', pg_temp.give(1, 'b', '또 비에게')::text, true);
select is((select round_id::text from public.gift_boxes where id = current_setting('test.b3')::uuid), current_setting('test.r2'), 'the same friend gets another gift in it');
select throws_ok($$ select pg_temp.give(1, 'b', '두 번째') $$, 'P0001', 'already_sent', 'one per round still');
select throws_ok($$ select public.update_gift(current_setting('test.b1')::uuid, '{"box_color":"red","ribbon_color":"gold","letter":"옛것 고치기"}') $$, 'P0001', 'deadline_passed', 'a past gift stays as it was');
select pg_temp.as_user('c');
select is(public.open_gift(current_setting('test.m1')::uuid) ->> 'letter', '마니또', 'an unopened past gift still opens');
select lives_ok($$ insert into public.gift_replies (box_id, message) values (current_setting('test.m1')::uuid, '늦었지만 고마워') $$, 'and takes a reply');
select pg_temp.as_user('b');
select throws_ok($$ select public.open_gift(current_setting('test.b3')::uuid) $$, 'P0001', 'not_opened_yet', 'the new one is locked');
select is((select count(*)::int from public.gift_box_contents), 1, 'b reads the past letter only');

-- 추첨하지 않은 채 다음 날짜를 정해도 앞 회차의 마니또는 전달된다
select pg_temp.as_user('c');
select set_config('test.m2', pg_temp.give(1, null, '둘째 마니또')::text, true);
reset role;
update public.gift_rounds set open_at = now() - interval '1 hour' where id = current_setting('test.r2')::uuid;
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '9 days') $$, 'the leader moves on before anyone came');
select isnt((select recipient_id from public.gift_boxes where id = current_setting('test.m2')::uuid), null, 'the undrawn round was drawn first');

-- 그룹장의 계정이 지워지면 가장 먼저 들어온 멤버가 잇는다
reset role;
delete from auth.users where id = pg_temp.u('a');
set local role authenticated;
select pg_temp.as_user('c');
select is(public.group_leader(pg_temp.g(1)), pg_temp.u('c'), 'the earliest member leads next');
select lives_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '4 days', (select id from public.gift_rounds where group_id = pg_temp.g(1) order by open_at desc limit 1)) $$, 'and moves the date');
reset role;
update public.gift_rounds set open_at = now() - interval '1 minute'
 where id = (select id from public.gift_rounds where group_id = pg_temp.g(1) order by open_at desc limit 1);
set local role authenticated;
select pg_temp.as_user('c');
select lives_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '10 minutes') $$, 'next round after opening can be 10 minutes away');

set local role anon;
select throws_ok($$ select count(*) from public.gift_rounds $$, '42501', null, 'signed out reads no round');
select throws_ok($$ select public.set_open_date(pg_temp.g(1), now() + interval '1 day') $$, '42501', null, 'nor sets a date');

reset role;
insert into public.draws (round_id, group_id, seed) select id, group_id, 1 from public.gift_rounds where group_id = pg_temp.g(2);
set local role authenticated;
select pg_temp.as_user('e');
select throws_ok($$ select public.set_open_date(pg_temp.g(2), now() + interval '4 days', (select id from public.gift_rounds where group_id = pg_temp.g(2))) $$, 'P0001', 'already_opened', 'a drawn round is never shut again');

select * from finish();
rollback;
