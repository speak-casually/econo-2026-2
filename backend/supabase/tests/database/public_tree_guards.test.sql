-- BE-03 막혀야 하는 경로: PR #2 기획 리뷰(11/27) 반영분
-- 공개 전 잠금, 좋아요 반응 마감, 신고 사유, 쓰기 횟수 제한
begin;
select plan(24);
-- 실제 마감일이 지나도 테스트가 돌도록 상대 시각으로 둔다
update public.app_config set deadline_at = now() + interval '1 day', open_at = now() + interval '2 days',
  tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'),
  ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000e', '관리자');
-- 남의 카드 60장: 좋아요 한도와 신고 대상에 쓴다. updated_at은 과거로 고정한다.
insert into auth.users (id, email)
  select format('50000000-0000-0000-0000-%s', lpad(i::text, 12, '0'))::uuid, format('u%s@test.local', i)
    from generate_series(1, 60) i;
insert into public.profiles (id, nickname)
  select format('50000000-0000-0000-0000-%s', lpad(i::text, 12, '0'))::uuid, format('사람%s', i)
    from generate_series(1, 60) i;
insert into public.groups (id, name, created_by) values ('20000000-0000-0000-0000-0000000000f1', '우리', '00000000-0000-0000-0000-00000000000a');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000e');
insert into public.group_members (group_id, user_id)
  select '20000000-0000-0000-0000-0000000000f1', format('50000000-0000-0000-0000-%s', lpad(i::text, 12, '0'))::uuid from generate_series(1, 60) i;
insert into public.tree_cards (group_id, house_id, user_id, template, letter, updated_at)
  select '20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', format('50000000-0000-0000-0000-%s', lpad(i::text, 12, '0'))::uuid, 'tree', format('카드 %s', i), '2026-01-01'
    from generate_series(1, 60) i;
insert into public.banned_words values ('나쁜말') on conflict do nothing;

-- 공개 전 -------------------------------------------------------------------------
update public.app_config set service_open_at = now() + interval '1 day';
insert into public.tree_cards (id, group_id, house_id, user_id, template, letter) values
  ('40000000-0000-0000-0000-00000000000e', '20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000e', 'tree', '첫 카드 준비');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'tree', '일찍 왔다') $$, '42501', null, 'card rejected before open');
select throws_ok($$ insert into public.card_likes (card_id) values ('40000000-0000-0000-0000-00000000000e') $$, '42501', null, 'like rejected before open');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('card', '40000000-0000-0000-0000-00000000000e', 'spam') $$,
  '42501', null, 'report rejected before open');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select lives_ok($$ update public.tree_cards set letter = '관리자는 공개 전에도 고친다' where user_id = auth.uid() $$, 'admin can edit card before open');

reset role;
update public.app_config set service_open_at = now() - interval '1 day';
set local role authenticated;

-- 신고 사유 --------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ insert into public.reports (target_type, target_id) values ('card', '40000000-0000-0000-0000-00000000000e') $$,
  '23502', null, 'report without reason rejected');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('card', '40000000-0000-0000-0000-00000000000e', 'boring') $$,
  '23514', null, 'unknown reason rejected');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values ('card', '40000000-0000-0000-0000-00000000000e', 'spam') $$,
  'report with reason accepted');

-- 없는 대상은 신고할 수 없다
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('card', gen_random_uuid(), 'spam') $$,
  'P0001', 'target_not_found', 'report on missing card rejected');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('profile', gen_random_uuid(), 'spam') $$,
  'P0001', 'target_not_found', 'report on missing profile rejected');

-- 신고 하루 20회: 위에서 1회 + 19회 = 20회까지 되고, 21번째는 rate_limited
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   select 'profile', format('50000000-0000-0000-0000-%s', lpad(i::text, 12, '0'))::uuid, 'other'
                     from generate_series(1, 19) i $$, '20 reports a day allowed');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('profile', '50000000-0000-0000-0000-000000000020', 'other') $$,
  'P0001', 'rate_limited', '21st report in a day rejected');

-- 카드 저장 분당 10회: 걸기 1 + 수정 9 = 10회까지 되고, 11번째는 rate_limited ------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'tree', '저장 1') $$, 'card save 1');
select lives_ok($$ do $do$ begin
                     for i in 2..10 loop
                       update public.tree_cards set letter = '저장 ' || i where user_id = auth.uid();
                     end loop;
                   end $do$ $$, 'card saves 2-10');
select throws_ok($$ update public.tree_cards set letter = '저장 11' where user_id = auth.uid() $$,
  'P0001', 'rate_limited', '11th card save in a minute rejected');
-- 한도에 걸린 뒤에는 금칙어 검사 결과도 알려주지 않는다(횟수 검사가 먼저)
select throws_ok($$ update public.tree_cards set letter = '나쁜말' where user_id = auth.uid() $$,
  'P0001', 'rate_limited', 'rate limit checked before banned words');
-- 1분이 지나면 다시 된다 (기록을 1분 전으로 옮겨서 시험한다)
reset role;
update public.write_events set created_at = created_at - interval '61 seconds'
 where user_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ update public.tree_cards set letter = '1분 뒤' where user_id = auth.uid() $$, 'card save allowed again after a minute');
select throws_ok($$ select count(*) from public.write_events $$, '42501', null, 'client cannot read write_events');

-- 좋아요는 카드 저장 횟수에 들어가지 않는다 --------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$ insert into public.card_likes (card_id)
                   select id from public.tree_cards where letter like '카드 %' order by letter limit 10 $$,
  '10 likes in a minute');
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', 'tree', '좋아요 뒤에도 걸 수 있다') $$,
  'card save allowed after 10 likes');
select lives_ok($$ insert into public.card_likes (card_id) select id from public.tree_cards where letter = '카드 20' $$,
  '11th like in the same minute allowed');
select is((select count(*)::int from public.tree_cards where letter like '카드 %' and updated_at <> '2026-01-01'), 0,
  'like does not touch updated_at');

-- 좋아요 반응 마감 --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$ insert into public.card_likes (card_id) values ('40000000-0000-0000-0000-00000000000e') $$, 'like before react deadline');

reset role;
update public.app_config set react_deadline_at = now() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ insert into public.card_likes (card_id) values ('40000000-0000-0000-0000-00000000000e') $$, '42501', null, 'like rejected after react deadline');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select results_eq($$ with d as (delete from public.card_likes where user_id = auth.uid() returning 1) select count(*)::int from d $$,
  $$ values (0) $$, 'cancel does nothing after react deadline');

select * from finish();
rollback;
