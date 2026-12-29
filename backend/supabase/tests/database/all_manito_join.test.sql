-- BE-08 모두 마니또 참여: 멤버 행과 마니또 상자는 한 트랜잭션
begin;
select plan(24);
-- 실제 마감일이 지나도 테스트가 돌도록 상대 시각으로 둔다
update public.app_config set deadline_at = now() + interval '1 day', open_at = now() + interval '2 days',
  tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'), ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨'), ('00000000-0000-0000-0000-00000000000d', '디');
update public.app_config set service_open_at = now() - interval '1 day';

-- 만들기 (a) ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok($$ select * from public.create_group('빈 상자', true, '{"box_color":"red","ribbon_color":"gold","letter":null,"photo_paths":[],"youtube_id":null}') $$,
                 'P0001', 'empty_contents', 'create with empty box rejected');
-- 멤버가 없는 그룹은 RLS 때문에 a에게 안 보이므로, 남았는지는 RLS를 건너뛰는 역할로 센다
reset role;
select is((select count(*)::int from public.groups where name = '빈 상자')
          + (select count(*)::int from public.group_members where user_id = '00000000-0000-0000-0000-00000000000a'),
          0, 'failed create leaves no group or member');
set local role authenticated;

select throws_ok($$ select * from public.create_group('상자 없음', true, null) $$,
                 'P0001', 'manito_box_required', 'create without box rejected');

select set_config('test.code', (select invite_code from public.create_group('모두 마니또', true,
  '{"box_color":"red","ribbon_color":"gold","stickers":[],"letter":"입장 상자"}')), true);
select set_config('test.gid', (select id::text from public.groups where name = '모두 마니또'), true);
select is((select count(*)::int from public.groups where name = '모두 마니또' and all_manito), 1, 'all-manito group created');
select is((select count(*)::int from public.group_members where group_id = current_setting('test.gid')::uuid), 1, 'creator is a member');
select is((select count(*)::int from public.gift_boxes where group_id = current_setting('test.gid')::uuid and kind = 'manito'), 1, 'creator manito box created');

select throws_ok($$ select public.delete_gift((select id from public.gift_boxes where group_id = current_setting('test.gid')::uuid)) $$,
                 'P0001', 'manito_box_locked', 'entry box cannot be deleted');
select lives_ok($$ select public.update_gift((select id from public.gift_boxes where group_id = current_setting('test.gid')::uuid),
                     '{"box_color":"blue","ribbon_color":"gold","letter":"고친 입장 선물"}') $$, 'entry box can be updated');
select is((select c.letter from public.gift_box_contents c join public.gift_boxes b on b.id = c.box_id
            where b.group_id = current_setting('test.gid')::uuid), '고친 입장 선물', 'entry box letter updated');

-- 참여 (b) ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok(format($$ select public.join_group(%L) $$, current_setting('test.code')), 'P0001', 'manito_box_required', 'join without box rejected');
reset role;
select is((select count(*)::int from public.group_members where group_id = current_setting('test.gid')::uuid), 1, 'member count unchanged after no-box join');
set local role authenticated;
select throws_ok(format($$ select public.join_group(%L, '{"box_color":"red","ribbon_color":"gold","letter":"  ","photo_paths":[]}') $$, current_setting('test.code')),
                 'P0001', 'empty_contents', 'join with empty box rejected');
reset role;
select is((select count(*)::int from public.group_members where group_id = current_setting('test.gid')::uuid and user_id = auth.uid()), 0, 'no member row left by failed join');
set local role authenticated;

select lives_ok(format($$ select public.join_group(%L, '{"box_color":"blue","ribbon_color":"gold","letter":"반가워요"}') $$, current_setting('test.code')),
                'join with valid box');
reset role;
select is((select count(*)::int from public.group_members where group_id = current_setting('test.gid')::uuid), 2, 'member added');
select is((select count(*)::int from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
            where b.group_id = current_setting('test.gid')::uuid and b.kind = 'manito' and c.sender_id = auth.uid()), 1, 'joiner manito box created');
set local role authenticated;

select lives_ok(format($$ select public.join_group(%L, '{"box_color":"blue","ribbon_color":"gold","letter":"또"}') $$, current_setting('test.code')), 'rejoin returns without error');
reset role;
select is((select count(*)::int from public.gift_boxes where group_id = current_setting('test.gid')::uuid), 2, 'rejoin creates no new box');
set local role authenticated;

select lives_ok(format($$ select public.place_gift(%L, 'designated', '00000000-0000-0000-0000-00000000000a', '{"box_color":"red","ribbon_color":"gold","letter":"추가"}') $$,
                       current_setting('test.gid')), 'member can also send designated gift');

-- 상자가 객체가 아니면 형식 에러이고 멤버 행이 남지 않는다 (d)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select throws_ok(format($$ select public.join_group(%L, '"상자"') $$, current_setting('test.code')), 'P0001', 'invalid_gift_box', 'join with string box rejected');
select throws_ok(format($$ select public.join_group(%L, '[]') $$, current_setting('test.code')), 'P0001', 'invalid_gift_box', 'join with array box rejected');
select throws_ok(format($$ select public.join_group(%L, 'null') $$, current_setting('test.code')), 'P0001', 'invalid_gift_box', 'join with json null box rejected');
reset role;
select is((select count(*)::int from public.group_members where group_id = current_setting('test.gid')::uuid), 2, 'no member row left by malformed box');
set local role authenticated;

-- 일반 그룹 ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('test.code2', (select invite_code from public.create_group('일반', false)), true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('test.gid2', public.join_group(current_setting('test.code2'), '{"box_color":"red","ribbon_color":"gold","letter":"무시"}')::text, true);
reset role;
select is((select count(*)::int from public.group_members where group_id = current_setting('test.gid2')::uuid)
          * 10 + (select count(*)::int from public.gift_boxes where group_id = current_setting('test.gid2')::uuid), 20,
          'plain group: 2 members, box ignored');
set local role authenticated;

select * from finish();
rollback;
