-- 토스 개봉 푸시: 누구에게 언제 보내는지, 한 번만 보내는지
begin;
select plan(23);

-- 그룹 1의 멤버: a·b·c·d. e: 그룹 밖. 알림을 켠 사람: a·b·d·e
create function pg_temp.u(x text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000000000' || x)::uuid $$;
create function pg_temp.g(n int) returns uuid language sql immutable as $$ select ('20000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.r(n int) returns uuid language sql immutable as $$ select ('30000000-0000-0000-0000-00000000000' || n)::uuid $$;
-- 지금 보낼 사람을 글자로
create function pg_temp.due() returns text language sql as $$
  select coalesce(string_agg(right(d.user_id::text, 1), '' order by d.user_id), '') from public._due_open_pushes() d $$;

insert into auth.users (id, email) select pg_temp.u(x), x || '@test.local' from unnest(array['a','b','c','d','e']) x;
insert into public.profiles (id, nickname) select pg_temp.u(x), '사람' || x from unnest(array['a','b','c','d','e']) x;
insert into public.groups (id, name, created_by) values (pg_temp.g(1), '하나', pg_temp.u('a'));
insert into public.group_members (group_id, user_id, joined_at)
  select pg_temp.g(1), pg_temp.u(x), now() - interval '10 days' from unnest(array['a','b','c','d']) x;
update public.app_config set service_open_at = now() - interval '9 days';
insert into public.toss_push_subscriptions (user_id, anon_key, agreed_at)
  select pg_temp.u(x), 'key-' || x, now() - interval '5 days' from unnest(array['a','b','d','e']) x;
insert into public.gift_rounds (id, group_id, open_at) values (pg_temp.r(1), pg_temp.g(1), now() + interval '1 day');

-- 대상 -------------------------------------------------------------------------------------
update public.gift_rounds set open_at = now() where id = pg_temp.r(1);
select is(pg_temp.due(), '', 'a round without a gift sends nothing');
update public.gift_rounds set open_at = now() + interval '1 day' where id = pg_temp.r(1);

select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', pg_temp.u('a')), true);
set local role authenticated;
select lives_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
  '{"box_color":"red","ribbon_color":"gold","letter":"안녕"}'::jsonb) $$, 'a gift is placed');
reset role;

select is(pg_temp.due(), '', 'nothing before the open time');
update public.gift_rounds set open_at = now() + interval '1 second' where id = pg_temp.r(1);
select is(pg_temp.due(), '', 'nor a second before it');
update public.gift_rounds set open_at = now() where id = pg_temp.r(1);
select is(pg_temp.due(), 'abd', 'members who agreed, at the open time; not c (no consent) nor e (outsider)');
update public.gift_rounds set open_at = now() - interval '59 minutes' where id = pg_temp.r(1);
select is(pg_temp.due(), 'abd', 'still within the hour');
update public.gift_rounds set open_at = now() - interval '1 hour' where id = pg_temp.r(1);
select is(pg_temp.due(), '', 'an hour late is too late');

update public.gift_rounds set open_at = now() - interval '10 minutes' where id = pg_temp.r(1);
update public.toss_push_subscriptions set agreed_at = now() - interval '5 minutes' where user_id = pg_temp.u('b');
update public.group_members set joined_at = now() - interval '5 minutes' where user_id = pg_temp.u('d');
select is(pg_temp.due(), 'a', 'not someone who agreed or joined after the open');
update public.toss_push_subscriptions set agreed_at = now() - interval '5 days';
update public.group_members set joined_at = now() - interval '10 days';

-- 권한 -------------------------------------------------------------------------------------
set local role authenticated;
select results_eq($$ select user_id from public.toss_push_subscriptions $$, $$ values (pg_temp.u('a')) $$, 'I read only my own subscription');
select throws_ok($$ select anon_key from public.toss_push_subscriptions $$, '42501', null, 'never the key');
select throws_ok($$ insert into public.toss_push_subscriptions (user_id, anon_key) values ('00000000-0000-0000-0000-00000000000a', 'x') $$, '42501', null, 'no direct insert');
select throws_ok($$ update public.toss_push_subscriptions set agreed_at = now() $$, '42501', null, 'no direct update');
select throws_ok($$ select * from public.toss_push_logs $$, '42501', null, 'no reading the logs');
select throws_ok($$ select * from public.claim_open_pushes(5) $$, '42501', null, 'no claiming');
select throws_ok($$ select * from public._due_open_pushes() $$, '42501', null, 'no listing who is due');
set local role anon;
select throws_ok($$ select user_id from public.toss_push_subscriptions $$, '42501', null, 'signed out reads nothing');

-- 한 번만 ------------------------------------------------------------------------------------
reset role;
set local role service_role;
select results_eq($$ select round_id, group_id, user_id, anon_key from public.claim_open_pushes(2) order by user_id $$,
  $$ values (pg_temp.r(1), pg_temp.g(1), pg_temp.u('a'), 'key-a'), (pg_temp.r(1), pg_temp.g(1), pg_temp.u('b'), 'key-b') $$, 'the first two are claimed with their keys');
select results_eq($$ select user_id from public.claim_open_pushes(2) $$, $$ values (pg_temp.u('d')) $$, 'then the rest');
select is((select count(*)::int from public.claim_open_pushes(5)), 0, 'no one twice');
update public.toss_push_logs set status = 'failed';
select is((select count(*)::int from public.claim_open_pushes(5)), 0, 'nor after a failure');
reset role;

-- 끄기 --------------------------------------------------------------------------------------
set local role authenticated;
delete from public.toss_push_subscriptions;
reset role;
select is((select string_agg(right(user_id::text, 1), '' order by user_id) from public.toss_push_subscriptions), 'bde', 'turning off removes only mine');

select is((select count(*)::int from cron.job where jobname = 'open-notifications'), 0, 'the 12/25 job is gone');
select is((select schedule from cron.job where jobname = 'toss-open-push'), '* * * * *', 'the push job runs every minute');

select * from finish();
rollback;
