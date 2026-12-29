-- 카드 댓글과 댓글 좋아요: 카드를 읽는 사람만 읽고 쓰고, 지우기는 쓴 사람만, 숨김은 관리자만
begin;
select plan(40);

delete from public.groups;
delete from auth.users;

-- g1: a·b·c. f는 어느 그룹에도 없다. a의 카드가 b의 집에 걸려 있다.
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, x || '@test.local' from unnest(array['a','b','c','f']) x;
insert into public.profiles (id, nickname)
  select ('00000000-0000-0000-0000-00000000000' || x)::uuid, '사람' || x from unnest(array['a','b','c','f']) x;
insert into public.groups (id, name) values ('20000000-0000-0000-0000-000000000001', '하나');
insert into public.group_members (group_id, user_id)
  select '20000000-0000-0000-0000-000000000001'::uuid, ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c']) x;
update public.app_config set service_open_at = now() - interval '1 day', deadline_at = now() + interval '1 day',
  open_at = now() + interval '2 days', tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';
insert into public.tree_cards (id, group_id, house_id, user_id, template, letter) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 'tree', '편지');
insert into public.banned_words (word) values ('나쁜말') on conflict do nothing;

create function pg_temp.as_user(x text, admin boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || x, 'role', 'authenticated',
    'app_metadata', case when admin then '{"role":"admin"}'::json else '{}'::json end)::text, true) $$;
create function pg_temp.say(p text) returns text language sql as $$
  select format('insert into public.card_comments (card_id, body) values (%L, %L)', '40000000-0000-0000-0000-000000000001', p) $$;
create function pg_temp.shown() returns int language sql security definer as $$ select comment_count from public.tree_cards $$;
create function pg_temp.likes(p text) returns int language sql security definer as $$ select like_count from public.card_comments where body = p $$;
create function pg_temp.id_of(p text) returns uuid language sql security definer as $$ select id from public.card_comments where body = p $$;

set local role authenticated;

-- 쓰기 ---------------------------------------------------------------------------------
select pg_temp.as_user('b');
select lives_ok(pg_temp.say('첫 댓글'), 'member comments on a card');
select pg_temp.as_user('c');
select lives_ok(pg_temp.say('둘째 댓글'), 'another member too, before open_at');
select lives_ok(pg_temp.say(repeat('가', 100)), '100 characters fit');
select throws_ok(pg_temp.say(repeat('가', 101)), '23514', null, '101 do not');
select throws_ok(pg_temp.say(''), '23514', null, 'empty rejected');
select throws_ok(pg_temp.say(' 　 '), '23514', null, 'blank rejected');
select throws_ok(pg_temp.say('나쁜 말'), 'P0001', 'banned_word', 'banned word rejected, spaces or not');
select throws_ok($$ insert into public.card_comments (card_id, body, user_id) values
  ('40000000-0000-0000-0000-000000000001', '사칭', '00000000-0000-0000-0000-00000000000a') $$, '42501', null, 'cannot comment as someone else');
select throws_ok($$ insert into public.card_comments (card_id, body, like_count) values
  ('40000000-0000-0000-0000-000000000001', '조작', 9) $$, '42501', null, 'cannot set the like count');
select throws_ok($$ update public.card_comments set body = '수정' $$, '42501', null, 'cannot edit');
select throws_ok($$ update public.tree_cards set comment_count = 9 $$, '42501', null, 'cannot set the comment count');
select is(pg_temp.shown(), 3, 'the card counts its comments');

-- 읽기 ---------------------------------------------------------------------------------
select pg_temp.as_user('a');
select is((select count(*)::int from public.card_comments), 3, 'the writer of the card reads them');
select pg_temp.as_user('f');
select is((select count(*)::int from public.card_comments), 0, 'an outsider reads none');
select throws_ok(pg_temp.say('외부인'), '42501', null, 'an outsider cannot comment');
select throws_ok(format('insert into public.comment_likes (comment_id) values (%L)', pg_temp.id_of('첫 댓글')), '42501', null, 'an outsider cannot like');
select throws_ok(format($$insert into public.reports (target_type, target_id, reason) values ('comment', %L, 'abuse')$$, pg_temp.id_of('첫 댓글')),
  'P0001', 'target_not_found', 'to an outsider a comment looks missing');
set local role anon;
select throws_ok('select 1 from public.card_comments', '42501', null, 'signed out reads none');
select throws_ok('select 1 from public.comment_likes', '42501', null, 'nor the likes');
set local role authenticated;

-- 좋아요 -------------------------------------------------------------------------------
select pg_temp.as_user('a');
select lives_ok(format('insert into public.comment_likes (comment_id) values (%L)', pg_temp.id_of('첫 댓글')), 'member likes a comment');
select throws_ok(format('insert into public.comment_likes (comment_id) values (%L)', pg_temp.id_of('첫 댓글')), '23505', null, 'once');
select throws_ok(format($$insert into public.comment_likes (comment_id, user_id) values (%L, '00000000-0000-0000-0000-00000000000c')$$, pg_temp.id_of('첫 댓글')), '42501', null, 'not as someone else');
select is(pg_temp.likes('첫 댓글'), 1, 'counted');
select pg_temp.as_user('b');
select is((select count(*)::int from public.comment_likes), 0, 'who liked it is not shown, even to its writer');
delete from public.comment_likes;
select is(pg_temp.likes('첫 댓글'), 1, 'nobody takes back the like of another');
select pg_temp.as_user('a');
delete from public.comment_likes;
select is(pg_temp.likes('첫 댓글'), 0, 'taking it back is counted');

-- 신고와 숨김 ----------------------------------------------------------------------------
select lives_ok(format($$insert into public.reports (target_type, target_id, reason) values ('comment', %L, 'abuse')$$, pg_temp.id_of('첫 댓글')), 'member reports a comment');
select throws_ok(format('select public.admin_set_comment_hidden(%L, true)', pg_temp.id_of('첫 댓글')), 'P0001', 'forbidden', 'only an admin hides');
select pg_temp.as_user('f', true);
select results_eq($$ select target_type, preview, hidden from public.admin_list_reports() $$, $$ values ('comment', '첫 댓글', false) $$, 'the admin list shows the comment');
select lives_ok(format('select public.admin_set_comment_hidden(%L, true)', pg_temp.id_of('첫 댓글')), 'admin hides it');
select is((select hidden from public.admin_list_reports()), true, 'the list says so');
select is(pg_temp.shown(), 2, 'a hidden comment is not counted');
select pg_temp.as_user('a');
select is((select count(*)::int from public.card_comments where body = '첫 댓글'), 0, 'others no longer read it');
select throws_ok(format('insert into public.comment_likes (comment_id) values (%L)', pg_temp.id_of('첫 댓글')), '42501', null, 'nor like it');

-- 지우기 -------------------------------------------------------------------------------
delete from public.card_comments;
select is(pg_temp.shown(), 2, 'the writer of the card cannot delete comments of others');
select pg_temp.as_user('b');
delete from public.card_comments;
select is(pg_temp.shown(), 2, 'deleting a hidden one leaves the count');
select pg_temp.as_user('c');
delete from public.card_comments where body = '둘째 댓글';
select is(pg_temp.shown(), 1, 'the writer deletes theirs');

-- 횟수 제한과 마감 ------------------------------------------------------------------------
-- c는 이미 둘을 썼다. 거부된 쓰기는 되돌려져 세지 않는다.
do $$ begin for i in 1..8 loop execute pg_temp.say('연속 ' || i); end loop; end $$;
select throws_ok(pg_temp.say('열한 번째'), 'P0001', 'rate_limited', 'ten a minute');
reset role;
update public.app_config set react_deadline_at = now() - interval '1 second', tree_deadline_at = now() - interval '2 seconds',
  open_at = now() - interval '3 seconds', deadline_at = now() - interval '4 seconds';
set local role authenticated;
select pg_temp.as_user('b');
select throws_ok(pg_temp.say('늦은 댓글'), '42501', null, 'closed with the likes');
reset role;
delete from public.tree_cards;
select is((select count(*)::int from public.card_comments), 0, 'comments go with their card');

select * from finish();
rollback;
