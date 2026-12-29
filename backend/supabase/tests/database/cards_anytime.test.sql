-- 카드·댓글·좋아요는 마감이 없고, 카드는 같은 집에 하루 한 장
begin;
select plan(21);

delete from public.groups;
delete from auth.users;
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, x || '@test.local' from unnest(array['a','b','c','f']) x;
insert into public.profiles (id, nickname)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, '사람' || x from unnest(array['a','b','c','f']) x;
insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at)
  select id, now(), now() from public.profiles;
insert into public.groups (id, name) values ('20000000-0000-0000-0000-000000000001', '하나');
insert into public.group_members (group_id, user_id)
  select '20000000-0000-0000-0000-000000000001'::uuid, ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c']) x;

-- 옛 마감이 모두 지났다
update public.app_config set service_open_at = now() - interval '9 days', deadline_at = now() - interval '8 days',
  open_at = now() - interval '7 days', tree_deadline_at = now() - interval '6 days', react_deadline_at = now() - interval '5 days';

create function pg_temp.as_user(x text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-00000000000%s","role":"authenticated"}', x), true) $$;
create function pg_temp.hang(house text, letter text) returns text language sql as $$
  select format('insert into public.tree_cards (group_id, house_id, template, letter) values (%L, %L, %L, %L)',
    '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000' || house, 'tree', letter) $$;
create function pg_temp.at(t timestamptz) returns text language sql as $$
  select format('insert into public.tree_cards (group_id, house_id, user_id, template, letter, created_at) values (%L, %L, %L, %L, %L, %L)',
    '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'tree', '경계', t) $$;

set local role authenticated;
select pg_temp.as_user('a');
select lives_ok(pg_temp.hang('b', '오늘'), 'hangs after the old deadline');
select throws_ok(pg_temp.hang('b', '오늘 또'), '23505', null, 'second card at one house on one day rejected');
select lives_ok(pg_temp.hang('c', '다른 집'), 'another house on the same day is fine');
select lives_ok($$ update public.tree_cards set letter = '고친 오늘' where letter = '오늘' $$, 'edits after the old deadline');
select throws_ok($$ update public.tree_cards set created_at = now() - interval '3 days' $$, '42501', null, 'the day of a card cannot be changed');
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter, created_at) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'tree', '날짜 속이기', now() - interval '3 days') $$,
  '42501', null, 'nor picked when hanging');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('card-images', '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png', '00000000-0000-0000-0000-00000000000a',
   '{"mimetype":"image/png","size":1000}') $$, 'uploads a picture after the old deadline');

select results_eq($$ with d as (delete from public.tree_cards where letter = '고친 오늘' returning 1) select count(*)::int from d $$,
  $$ values (1) $$, 'deletes today''s card');
select lives_ok(pg_temp.hang('b', '지우고 다시'), 'and hangs another today');

reset role;
update public.tree_cards set created_at = now() - interval '1 day' where letter = '지우고 다시';
set local role authenticated;
select lives_ok(pg_temp.hang('b', '다음 날'), 'a new day, a new card');
select is((select count(*)::int from public.tree_cards where house_id = '00000000-0000-0000-0000-00000000000b'), 2, 'yesterday''s card stays');

-- 하루는 한국 시각 0시에 바뀐다
reset role;
select lives_ok(pg_temp.at('2026-12-20 23:59:59+09'), 'last second of a day');
select lives_ok(pg_temp.at('2026-12-21 00:00:00+09'), 'the next second is a new day');
select throws_ok(pg_temp.at('2026-12-21 23:59:59+09'), '23505', null, 'which lasts until midnight in Korea, not UTC');

-- 좋아요와 댓글도 마감이 없다
select id as card_id from public.tree_cards where letter = '다음 날' \gset
set local role authenticated;
select pg_temp.as_user('b');
select lives_ok(format('insert into public.card_likes (card_id) values (%L)', :'card_id'), 'likes after the old deadline');
select results_eq($$ with d as (delete from public.card_likes returning 1) select count(*)::int from d $$, $$ values (1) $$, 'and takes it back');
select lives_ok(format('insert into public.card_comments (card_id, body) values (%L, %L)', :'card_id', '늦은 댓글'), 'comments after the old deadline');
select lives_ok('insert into public.comment_likes (comment_id) select id from public.card_comments', 'likes a comment');
select results_eq($$ with d as (delete from public.comment_likes returning 1) select count(*)::int from d $$, $$ values (1) $$, 'and takes it back');

-- 그룹 밖 사람은 그대로 막힌다. 서비스가 열리기 전에도 막힌다.
select pg_temp.as_user('f');
select throws_ok(pg_temp.hang('b', '남의 그룹'), '42501', null, 'an outsider still cannot hang');
reset role;
update public.app_config set service_open_at = now() + interval '1 day';
set local role authenticated;
select pg_temp.as_user('b');
select throws_ok(pg_temp.hang('c', '너무 일러'), '42501', null, 'nor anyone before the service opens');

select * from finish();
rollback;
