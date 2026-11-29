-- BE-03 막혀야 하는 경로: PR #2 기획 리뷰(11/27) 반영분
-- 공개 전 잠금, 좋아요 반응 마감, 신고 사유, 쓰기 횟수 제한
begin;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'),
  ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000e', '관리자');

-- 공개 전 -------------------------------------------------------------------------
update public.app_config set service_open_at = now() + interval '1 day';
insert into public.tree_cards (id, user_id, template, letter) values
  ('40000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000e', 'tree', '첫 카드 준비');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ insert into public.tree_cards (template, letter) values ('tree', '일찍 왔다') $$, '42501', null, 'card rejected before open');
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

-- 신고 하루 20회: 위에서 1회 + 19회 = 20회까지 되고, 21번째는 rate_limited
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   select 'profile', gen_random_uuid(), 'other' from generate_series(1, 19) $$, '20 reports a day allowed');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('profile', gen_random_uuid(), 'other') $$,
  'P0001', 'rate_limited', '21st report in a day rejected');

-- 카드 저장 분당 10회: 걸기 1 + 수정 9 = 10회까지 되고, 11번째는 rate_limited ------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into public.tree_cards (template, letter) values ('tree', '저장 1') $$, 'card save 1');
select lives_ok($$ do $do$ begin
                     for i in 2..10 loop
                       update public.tree_cards set letter = '저장 ' || i where user_id = auth.uid();
                     end loop;
                   end $do$ $$, 'card saves 2-10');
select throws_ok($$ update public.tree_cards set letter = '저장 11' where user_id = auth.uid() $$,
  'P0001', 'rate_limited', '11th card save in a minute rejected');
-- 1분이 지나면 다시 된다 (기록을 1분 전으로 옮겨서 시험한다)
reset role;
update public.write_events set created_at = created_at - interval '61 seconds'
 where user_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ update public.tree_cards set letter = '1분 뒤' where user_id = auth.uid() $$, 'card save allowed again after a minute');
select throws_ok($$ select count(*) from public.write_events $$, '42501', null, 'client cannot read write_events');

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
