-- BE-07 선물상자 놓기·수정·삭제, 사진 저장소
begin;
select plan(60);
-- 실제 마감일이 지나도 테스트가 돌도록 상대 시각으로 둔다
update public.app_config set deadline_at = now() + interval '1 day', open_at = now() + interval '2 days',
  tree_deadline_at = now() + interval '3 days', react_deadline_at = now() + interval '4 days';

-- 준비 (postgres) ---------------------------------------------------------------------
-- a 보내는 사람, b 받는 사람, c 같은 그룹, d 그룹 밖
-- g1: a·b·c, g2: a·b (다른 그룹에서도 같은 사람에게 보낼 수 있는지), g3: a·b 모두 마니또
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'), ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨'), ('00000000-0000-0000-0000-00000000000d', '디');
insert into public.groups (id, name, all_manito, created_by) values
  ('20000000-0000-0000-0000-000000000001', '그룹1', false, '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000002', '그룹2', false, '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000003', '모두마니또', true, '00000000-0000-0000-0000-00000000000a');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b');
update public.app_config set service_open_at = now() - interval '1 day';

-- 모두 마니또 그룹의 입장 상자. 실제로는 join_group(BE-08)이 만들지만, 여기서는 BE-07 규칙만 보려고 내부 함수로 넣는다
select public._insert_gift_box('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","stickers":[],"letter":"입장 상자","photo_paths":[],"youtube_id":null}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public._insert_gift_box('20000000-0000-0000-0000-000000000001', auth.uid(), 'manito', null,
                     '{"box_color":"red","ribbon_color":"gold","letter":"우회"}') $$, '42501', null, 'client cannot call _insert_gift_box');

-- 놓기 -------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'manito', null,
                     '{"box_color":"red","ribbon_color":"gold","letter":"안녕"}') $$, 'P0001', 'not_member', 'non-member rejected');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000a',
                     '{"box_color":"red","ribbon_color":"gold","letter":"나에게"}') $$, 'P0001', 'invalid_recipient', 'self as recipient rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000d',
                     '{"box_color":"red","ribbon_color":"gold","letter":"밖으로"}') $$, 'P0001', 'invalid_recipient', 'other-group person rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', null,
                     '{"box_color":"red","ribbon_color":"gold","letter":"누구?"}') $$, 'P0001', 'invalid_recipient', 'designated without recipient rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","letter":null,"photo_paths":[],"youtube_id":null}') $$,
                 'P0001', 'empty_contents', 'empty contents rejected');
select throws_ok(format($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     jsonb_build_object('box_color','red','ribbon_color','gold','letter', %L)) $$, repeat('가', 1001)),
                 '23514', null, '1001-char letter rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","photo_paths":["00000000-0000-0000-0000-00000000000b/x.jpg"]}') $$,
                 'P0001', 'invalid_photo_path', 'other user photo path rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","youtube_id":"bad id!"}') $$,
                 '23514', null, 'bad youtube id rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","letter":"   "}') $$, 'P0001', 'empty_contents', 'whitespace-only letter counts as empty');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","photo_paths":"00000000-0000-0000-0000-00000000000a/x.jpg"}') $$,
                 'P0001', 'invalid_photo_path', 'non-array photo_paths rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","photo_paths":["00000000-0000-0000-0000-00000000000a/../00000000-0000-0000-0000-00000000000c/x.jpg"]}') $$,
                 'P0001', 'invalid_photo_path', 'dot-dot photo path rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","photo_paths":["00000000-0000-0000-0000-00000000000a/sub/x.jpg"]}') $$,
                 'P0001', 'invalid_photo_path', 'nested photo path rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","letter":"사진 null","photo_paths":[null]}') $$,
                 'P0001', 'invalid_photo_path', 'null photo path element rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":null,"ribbon_color":"gold","letter":"색 없음"}') $$, 'P0001', 'invalid_gift_box', 'null box_color rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":5,"letter":"숫자 리본"}') $$, 'P0001', 'invalid_gift_box', 'non-string ribbon_color rejected');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '["red"]') $$, 'P0001', 'invalid_gift_box', 'non-object box rejected');
select lives_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000002', 'manito', null,
                     '{"box_color":"red","ribbon_color":"gold","letter":"사진 없음","photo_paths":null}') $$, 'null photo_paths treated as empty list');

select set_config('test.box', public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
  '{"box_color":"red","ribbon_color":"gold","stickers":[{"id":"star","x":0.4,"y":0.2}],"letter":"메리 크리스마스",
    "photo_paths":["00000000-0000-0000-0000-00000000000a/p1.jpg"],"youtube_id":"E8gmARGvPlI"}')::text, true);
select is((select letter from public.gift_box_contents where box_id = current_setting('test.box')::uuid), '메리 크리스마스', 'designated gift placed');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","letter":"또"}') $$, 'P0001', 'already_sent', 'second designated to same person rejected');
select lives_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000002', 'designated', '00000000-0000-0000-0000-00000000000b',
                     '{"box_color":"red","ribbon_color":"gold","letter":"다른 그룹에서"}') $$, 'same person in another group allowed');

select set_config('test.manito', public.place_gift('20000000-0000-0000-0000-000000000001', 'manito', null,
  '{"box_color":"green","ribbon_color":"red","letter":"마니또"}')::text, true);
select isnt(current_setting('test.manito'), null, 'manito gift placed');
select is((select recipient_id from public.gift_boxes where id = current_setting('test.manito')::uuid), null, 'manito has no recipient yet');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'manito', null,
                     '{"box_color":"green","ribbon_color":"red","letter":"두 번째"}') $$, 'P0001', 'already_sent', 'second manito in group rejected');

-- 수정 -------------------------------------------------------------------------------
select lives_ok(format($$ select public.update_gift(%L, '{"box_color":"blue","ribbon_color":"silver","letter":"고친 편지","photo_paths":[],"youtube_id":null}') $$,
                       current_setting('test.box')), 'sender updates gift');
select is((select letter from public.gift_box_contents where box_id = current_setting('test.box')::uuid), '고친 편지', 'letter updated');
select is((select box_color from public.gift_boxes where id = current_setting('test.box')::uuid), 'blue', 'box color updated');
select is((select recipient_id from public.gift_boxes where id = current_setting('test.box')::uuid),
          '00000000-0000-0000-0000-00000000000b'::uuid, 'update keeps recipient');
select lives_ok(format($$ select public.update_gift(%L, '{"box_color":"blue","ribbon_color":"silver","stickers":null,"letter":"고친 편지"}') $$,
                       current_setting('test.box')), 'null stickers accepted');
select is((select stickers from public.gift_boxes where id = current_setting('test.box')::uuid), '[]'::jsonb, 'null stickers stored as []');
select throws_ok(format($$ select public.update_gift(%L, '{"box_color":"blue","ribbon_color":"silver","photo_paths":["00000000-0000-0000-0000-00000000000c/x.jpg"]}') $$,
                        current_setting('test.box')), 'P0001', 'invalid_photo_path', 'update with other user photo path rejected');
select throws_ok(format($$ select public.update_gift(%L, '{"box_color":"blue","ribbon_color":"silver","letter":null,"photo_paths":[]}') $$,
                        current_setting('test.box')), 'P0001', 'empty_contents', 'update to empty contents rejected');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok(format($$ select public.update_gift(%L, '{"box_color":"red","ribbon_color":"gold","letter":"남의 것"}') $$, current_setting('test.box')),
                 'P0001', 'not_sender', 'other member cannot update');
select throws_ok(format($$ select public.delete_gift(%L) $$, current_setting('test.box')), 'P0001', 'not_sender', 'other member cannot delete');

-- 삭제 -------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok(format($$ select public.delete_gift(%L) $$, current_setting('test.manito')), 'manito in normal group can be deleted');
select is((select count(*)::int from public.gift_box_contents where box_id = current_setting('test.manito')::uuid), 0, 'contents deleted with box');
select throws_ok($$ select public.delete_gift((select b.id from public.gift_boxes b where b.group_id = '20000000-0000-0000-0000-000000000003')) $$,
                 'P0001', 'manito_box_locked', 'all-manito entry box cannot be deleted');

-- 사진 저장소 --------------------------------------------------------------------------
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                   values ('gift-photos', '00000000-0000-0000-0000-00000000000a/p1.jpg', '00000000-0000-0000-0000-00000000000a') $$,
  'upload to own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('gift-photos', '00000000-0000-0000-0000-00000000000b/p9.jpg', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload to other folder denied');
select lives_ok(format($$ select public.update_gift(%L, '{"box_color":"blue","ribbon_color":"silver","photo_paths":["00000000-0000-0000-0000-00000000000a/p1.jpg"]}') $$,
                       current_setting('test.box')), 'attach photo to gift');
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 1, 'uploader sees own photo');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 0, 'recipient cannot see photo before open');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 0, 'other member cannot see photo');

-- 바꾸기(이름 바꾸기·옮기기)는 Storage에서 update다. 본인 폴더 안에서, 마감 전에만.
-- 준비 파일은 owner_id 없이 넣어 a의 업로드 횟수에 세지 않는다. 정책은 경로의 첫 폴더만 본다.
reset role;
select lives_ok($$ insert into storage.objects (bucket_id, name) values
                   ('gift-photos', '00000000-0000-0000-0000-00000000000a/m.jpg'),
                   ('avatars', '00000000-0000-0000-0000-00000000000a/av.jpg') $$,
  'photo and avatar for update tests');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ update storage.objects set name = '00000000-0000-0000-0000-00000000000a/m2.jpg'
                    where bucket_id = 'gift-photos' and name = '00000000-0000-0000-0000-00000000000a/m.jpg' $$, 'rename own photo before deadline');
select throws_ok($$ update storage.objects set name = '00000000-0000-0000-0000-00000000000b/m2.jpg'
                     where bucket_id = 'gift-photos' and name = '00000000-0000-0000-0000-00000000000a/m2.jpg' $$,
                 '42501', null, 'move own photo into other folder denied');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select lives_ok($$ update storage.objects set name = '00000000-0000-0000-0000-00000000000c/m2.jpg'
                    where bucket_id = 'gift-photos' and name = '00000000-0000-0000-0000-00000000000a/m2.jpg' $$, 'other user update runs');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos' and name = '00000000-0000-0000-0000-00000000000a/m2.jpg'),
          1, 'renamed photo in place, untouched by other user');

-- 마감 후 ------------------------------------------------------------------------------
reset role;
update public.app_config set deadline_at = now() - interval '1 minute', open_at = now() - interval '1 second';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 1, 'recipient sees photo after open');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 0, 'other member still cannot see photo after open');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'manito', null,
                     '{"box_color":"red","ribbon_color":"gold","letter":"늦음"}') $$, 'P0001', 'deadline_passed', 'place rejected after deadline');
select throws_ok(format($$ select public.update_gift(%L, '{"box_color":"red","ribbon_color":"gold","letter":"늦음"}') $$, current_setting('test.box')),
                 'P0001', 'deadline_passed', 'update rejected after deadline');
select throws_ok(format($$ select public.delete_gift(%L) $$, current_setting('test.box')), 'P0001', 'deadline_passed', 'delete rejected after deadline');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('gift-photos', '00000000-0000-0000-0000-00000000000a/late.jpg', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload rejected after deadline');
select throws_ok($$ update storage.objects set bucket_id = 'gift-photos'
                     where bucket_id = 'avatars' and name = '00000000-0000-0000-0000-00000000000a/av.jpg' $$,
                 '42501', null, 'move from another bucket into gift-photos rejected after deadline');
select lives_ok($$ update storage.objects set bucket_id = 'avatars'
                    where bucket_id = 'gift-photos' and name = '00000000-0000-0000-0000-00000000000a/m2.jpg' $$, 'move out after deadline runs');
select is((select bucket_id from storage.objects where name = '00000000-0000-0000-0000-00000000000a/m2.jpg'),
          'gift-photos', 'photo cannot leave gift-photos after deadline');

-- 업로드 횟수: Storage는 행을 service_role로 쓰고 올린 사람은 owner_id에만 남는다. 그 상태를 그대로 흉내 낸다.
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                   select 'gift-photos', '00000000-0000-0000-0000-00000000000c/u' || i || '.jpg', '00000000-0000-0000-0000-00000000000c'
                     from generate_series(1, 10) i $$, '10 uploads in a minute allowed');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('gift-photos', '00000000-0000-0000-0000-00000000000c/u11.jpg', '00000000-0000-0000-0000-00000000000c') $$,
                 'P0001', 'rate_limited', '11th upload in a minute rejected');
select lives_ok($$ insert into storage.objects (bucket_id, name)
                   values ('gift-photos', 'server/upload.jpg') $$, 'upload without owner is not counted');

select * from finish();
rollback;
