-- BE-11 개봉과 고마워요 답장: 받는 사람만 개봉 시각 뒤에 열고, 처음 연 시각만 남는다
begin;
select plan(29);

-- a: 지정 선물을 보낸 사람, b: 받는 사람, c: 마니또를 보낸 같은 그룹 멤버, d: 그룹 밖
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local');
insert into public.profiles (id, nickname, avatar_path) values
  ('00000000-0000-0000-0000-00000000000a', '에이', 'a/avatar.png'), ('00000000-0000-0000-0000-00000000000b', '비', null),
  ('00000000-0000-0000-0000-00000000000c', '씨', null), ('00000000-0000-0000-0000-00000000000d', '디', null);
insert into public.groups (id, name, created_by) values
  ('20000000-0000-0000-0000-000000000001', '개봉', '00000000-0000-0000-0000-00000000000a');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c');
-- 지정 a→b, 마니또 c→b(추첨으로 배정된 상태)
insert into public.gift_boxes (id, group_id, recipient_id, kind, box_color, ribbon_color) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'designated', 'red', 'gold'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'manito', 'blue', 'gold');
insert into public.gift_box_contents (box_id, sender_id, letter, photo_paths, youtube_id) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '메리 크리스마스',
   '{00000000-0000-0000-0000-00000000000a/p.jpg}', 'dQw4w9WgXcQ'),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000c', '나는 마니또', '{}', null);

update public.app_config set service_open_at = now() - interval '10 days',
                             open_at = now() + interval '1 hour',
                             react_deadline_at = now() + interval '2 days';

-- 개봉 전 (b) ------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ select public.open_gift('30000000-0000-0000-0000-000000000001') $$, 'P0001', 'not_opened_yet', 'open before open_at rejected');
select throws_ok($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000001', '고마워') $$,
                 '42501', null, 'reply before open_at rejected');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('gift', '30000000-0000-0000-0000-000000000001', 'abuse') $$,
                 'P0001', 'not_opened_yet', 'gift report before open_at rejected');
reset role;
select is((select opened_at from public.gift_boxes where id = '30000000-0000-0000-0000-000000000001'), null, 'rejected open leaves opened_at empty');

update public.app_config set open_at = now() - interval '1 hour';

-- 개봉 후 (b) ------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('test.first', public.open_gift('30000000-0000-0000-0000-000000000001')::text, true);
select is(current_setting('test.first')::jsonb - 'opened_at',
          jsonb_build_object('box_id', '30000000-0000-0000-0000-000000000001', 'kind', 'designated',
                             'sender', jsonb_build_object('id', '00000000-0000-0000-0000-00000000000a', 'nickname', '에이', 'avatar_path', 'a/avatar.png'),
                             'letter', '메리 크리스마스', 'photo_paths', jsonb_build_array('00000000-0000-0000-0000-00000000000a/p.jpg'),
                             'youtube_id', 'dQw4w9WgXcQ',
                             'letter_drawing_path', null, 'layout', null),
          'open returns contents and sender');
select isnt(current_setting('test.first')::jsonb ->> 'opened_at', null, 'open returns opened_at');
select is((select opened_at from public.gift_boxes where id = '30000000-0000-0000-0000-000000000001'),
          (current_setting('test.first')::jsonb ->> 'opened_at')::timestamptz, 'opened_at recorded');

reset role;
update public.gift_boxes set opened_at = opened_at - interval '1 minute' where id = '30000000-0000-0000-0000-000000000001';
set local role authenticated;
select is((public.open_gift('30000000-0000-0000-0000-000000000001') ->> 'opened_at')::timestamptz,
          (current_setting('test.first')::jsonb ->> 'opened_at')::timestamptz - interval '1 minute',
          'reopen keeps first opened_at');

select is(public.open_gift('30000000-0000-0000-0000-000000000002') -> 'sender',
          jsonb_build_object('id', '00000000-0000-0000-0000-00000000000c', 'nickname', '씨', 'avatar_path', null),
          'manito open reveals sender');
select is(public.open_gift('30000000-0000-0000-0000-000000000002') ->> 'letter', '나는 마니또', 'manito open returns letter');
select throws_ok($$ update public.gift_boxes set opened_at = null where id = '30000000-0000-0000-0000-000000000001' $$,
                 '42501', null, 'client cannot write opened_at');

-- 남의 상자 -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$ select public.open_gift('30000000-0000-0000-0000-000000000001') $$, 'P0001', 'not_recipient', 'other member cannot open');
select throws_ok($$ select public.open_gift(gen_random_uuid()) $$, 'P0001', 'not_recipient', 'unknown box looks the same as not mine');
set local role anon;
select throws_ok($$ select public.open_gift('30000000-0000-0000-0000-000000000001') $$, '42501', null, 'anon cannot call open_gift');

-- 답장 ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000001', '고마워요!') $$,
                'recipient replies after open');
select is((select message from public.gift_replies where box_id = '30000000-0000-0000-0000-000000000001'), '고마워요!', 'recipient reads own reply');
select throws_ok($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000001', '한 번 더') $$,
                 '23505', null, 'second reply rejected');
select throws_ok(format($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000002', %L) $$, repeat('가', 51)),
                 '23514', null, '51-char reply rejected');
select throws_ok($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000002', E'\t　') $$,
                 '23514', null, 'whitespace-only reply rejected');
select throws_ok($$ update public.gift_replies set message = '고침' $$, '42501', null, 'reply cannot be edited');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000002', '내가 쓰기') $$,
                 '42501', null, 'non-recipient cannot reply');
select is((select count(*)::int from public.gift_replies), 0, 'member who is not sender reads no reply');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select message from public.gift_replies where box_id = '30000000-0000-0000-0000-000000000001'), '고마워요!', 'sender reads reply');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_replies), 0, 'outsider reads no reply');
set local role anon;
select is((select count(*)::int from public.gift_replies), 0, 'anon reads no reply');
set local role authenticated;

-- 선물 신고 ---------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('gift', '30000000-0000-0000-0000-000000000001', 'abuse') $$,
                 'P0001', 'not_recipient', 'non-recipient cannot report gift');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values ('gift', '30000000-0000-0000-0000-000000000002', 'abuse') $$,
                'recipient reports gift after open');
select throws_ok($$ insert into public.reports (target_type, target_id, reason) values ('gift', '30000000-0000-0000-0000-000000000002', 'spam') $$,
                 '23505', null, 'duplicate gift report rejected');

-- 반응 마감 후 -----------------------------------------------------------------------------
reset role;
update public.app_config set react_deadline_at = now() - interval '1 minute';
set local role authenticated;
select throws_ok($$ insert into public.gift_replies (box_id, message) values ('30000000-0000-0000-0000-000000000002', '늦은 답장') $$,
                 '42501', null, 'reply after react deadline rejected');
reset role;

select * from finish();
rollback;
