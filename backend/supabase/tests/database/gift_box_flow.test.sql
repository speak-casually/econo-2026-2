-- BE-17 선물상자 만들기 6단계: 크기·면 그림·위치(겉), 편지지 그림·배치(속)
begin;
select plan(36);

-- a 보내는 사람, b 받는 사람, c 같은 그룹
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'), ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨');
insert into public.groups (id, name, created_by) values
  ('20000000-0000-0000-0000-000000000001', '그룹', '00000000-0000-0000-0000-00000000000a');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c');
update public.app_config set service_open_at = now() - interval '1 day';
-- 회차 id를 그룹 id와 같게 둔다
insert into public.gift_rounds (id, group_id, open_at) select id, id, now() + interval '2 days' from public.groups where id::text like '20000000-%';
-- 면 그림: a가 올린 새 이름(버킷 맨 위 uuid)과 예전 이름(본인 폴더) 하나씩, b가 올린 것 하나.
-- 아래 저장·업로드가 a의 분당 횟수를 다 쓰므로, 횟수에 들지 않게 owner 없이 넣고 owner_id를 붙인다.
insert into storage.objects (bucket_id, name) values
  ('gift-faces', 'a1111111-1111-4111-8111-111111111111.png'),
  ('gift-faces', '00000000-0000-0000-0000-00000000000a/f2.png'),
  ('gift-faces', 'b2222222-2222-4222-8222-222222222222.png');
update storage.objects set owner_id = case when name like 'b%' then '00000000-0000-0000-0000-00000000000b'
                                           else '00000000-0000-0000-0000-00000000000a' end
 where bucket_id = 'gift-faces' and owner_id is null
   and name in ('a1111111-1111-4111-8111-111111111111.png', '00000000-0000-0000-0000-00000000000a/f2.png',
                'b2222222-2222-4222-8222-222222222222.png');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- 기본값 -------------------------------------------------------------------------------
select set_config('test.box', public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
  '{"box_color":"red","ribbon_color":"none","letter":"기본"}')::text, true);
select is((select (size_w, size_d, size_h, faces, spot_x, spot_y)::text from public.gift_boxes where id = current_setting('test.box')::uuid),
          '(150,120,100,{},,)', 'omitted fields get defaults');
select is((select (letter_drawing_path, layout)::text from public.gift_box_contents where box_id = current_setting('test.box')::uuid),
          '(,)', 'omitted inside fields are null');

-- 형식 에러 ----------------------------------------------------------------------------
-- 새 필드 하나만 틀린 입력으로 다른 그룹 멤버에게 보내 본다(검사가 저장보다 먼저라 상자는 생기지 않는다)
create temp table bad (name text, extra jsonb, code text, state text);
grant all on bad to authenticated;
insert into bad values
  ('size 79', '{"size":{"w":79,"d":120,"h":100}}', null, '23514'),
  ('size 201', '{"size":{"w":150,"d":201,"h":100}}', null, '23514'),
  ('size huge', '{"size":{"w":150,"d":120,"h":99999}}', null, '23514'),
  ('size over int', '{"size":{"w":3000000000,"d":120,"h":100}}', null, '23514'),
  ('size under int', '{"size":{"w":150,"d":-3e9,"h":100}}', null, '23514'),
  ('size over double', '{"size":{"w":150,"d":120,"h":1e400}}', null, '23514'),
  ('size non-integer', '{"size":{"w":150.5,"d":120,"h":100}}', 'invalid_gift_box', 'P0001'),
  ('size missing key', '{"size":{"w":150,"d":120}}', 'invalid_gift_box', 'P0001'),
  ('size string', '{"size":"big"}', 'invalid_gift_box', 'P0001'),
  ('faces bad key', '{"faces":{"bottom":"00000000-0000-0000-0000-00000000000a/f.png"}}', 'invalid_gift_box', 'P0001'),
  ('faces non-string', '{"faces":{"front":5}}', 'invalid_gift_box', 'P0001'),
  ('faces array', '{"faces":["x"]}', 'invalid_gift_box', 'P0001'),
  ('faces other user object', '{"faces":{"front":"b2222222-2222-4222-8222-222222222222.png"}}', 'invalid_photo_path', 'P0001'),
  ('faces no such object', '{"faces":{"front":"c3333333-3333-4333-8333-333333333333.png"}}', 'invalid_photo_path', 'P0001'),
  ('faces own folder, no object', '{"faces":{"top":"00000000-0000-0000-0000-00000000000a/x.png"}}', 'invalid_photo_path', 'P0001'),
  ('spot half null', '{"spot":{"x":0.5,"y":null}}', 'invalid_gift_box', 'P0001'),
  ('spot missing y', '{"spot":{"x":0.5}}', 'invalid_gift_box', 'P0001'),
  ('spot out of range', '{"spot":{"x":1.5,"y":0.5}}', null, '23514'),
  ('letter drawing other folder', '{"letter_drawing_path":"00000000-0000-0000-0000-00000000000b/l.png"}', 'invalid_photo_path', 'P0001'),
  ('letter drawing non-string', '{"letter_drawing_path":7}', 'invalid_photo_path', 'P0001'),
  ('layout array', '{"layout":[1]}', 'invalid_gift_box', 'P0001'),
  ('layout string', '{"layout":"x"}', 'invalid_gift_box', 'P0001'),
  ('layout over 8KB', jsonb_build_object('layout', jsonb_build_object('pad', (select string_agg(md5(i::text), '') from generate_series(1, 400) i))), null, '23514');
select is((select count(*)::int from bad), 23, 'bad cases prepared');

do $$
declare r record;
begin
  for r in select * from bad loop
    begin
      perform public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000c',
        '{"box_color":"red","ribbon_color":"gold","letter":"검사"}'::jsonb || r.extra);
      raise exception 'case % was accepted', r.name;
    exception when others then
      if sqlstate is distinct from r.state or (r.code is not null and sqlerrm is distinct from r.code) then
        raise exception 'case %: got % %', r.name, sqlstate, sqlerrm;
      end if;
    end;
  end loop;
end $$;
select pass('every bad new-field input rejected with its code');
select is((select count(*)::int from public.gift_boxes where recipient_id = '00000000-0000-0000-0000-00000000000c'), 0, 'rejected inputs stored nothing');

-- 정상 저장 ----------------------------------------------------------------------------
select lives_ok($$ select public.update_gift(current_setting('test.box')::uuid,
  '{"box_color":"blue","ribbon_color":"gold","letter":"편지",
    "size":{"w":200,"d":80,"h":90},
    "faces":{"front":"a1111111-1111-4111-8111-111111111111.png","top":"00000000-0000-0000-0000-00000000000a/f2.png"},
    "spot":{"x":0.62,"y":0.9},
    "letter_drawing_path":"00000000-0000-0000-0000-00000000000a/l.png",
    "layout":{"letter":{"paper":"snow","x":0.3},"photos":[],"record":null}}') $$, 'update stores new fields');
select is((select (size_w, size_d, size_h, spot_x, spot_y)::text from public.gift_boxes where id = current_setting('test.box')::uuid),
          '(200,80,90,0.62,0.9)', 'size and spot stored');
select is((select faces from public.gift_boxes where id = current_setting('test.box')::uuid),
          '{"front":"a1111111-1111-4111-8111-111111111111.png","top":"00000000-0000-0000-0000-00000000000a/f2.png"}'::jsonb, 'faces stored: my new-style and my old-style object');
select is((select layout -> 'letter' ->> 'paper' from public.gift_box_contents where box_id = current_setting('test.box')::uuid), 'snow', 'layout stored');
select lives_ok($$ select public.update_gift(current_setting('test.box')::uuid,
  '{"box_color":"blue","ribbon_color":"gold","letter":"편지","spot":{"x":1e-50,"y":0.12345}}') $$,
  'spot below real precision saves');
select is((select (spot_x, spot_y)::text from public.gift_boxes where id = current_setting('test.box')::uuid),
          '(0,0.1235)', 'spot rounded to 4 places');
select throws_ok($$ select public.place_gift('20000000-0000-0000-0000-000000000001', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter_drawing_path":"00000000-0000-0000-0000-00000000000a/l.png"}') $$,
  'P0001', 'empty_contents', 'letter drawing alone is not contents');

-- 경계값과 null 생략 ---------------------------------------------------------------------
select lives_ok($$ select public.update_gift(current_setting('test.box')::uuid,
  '{"box_color":"blue","ribbon_color":"gold","letter":"경계","size":{"w":80,"d":200,"h":80},"faces":null,"spot":{"x":0,"y":1},"layout":null}') $$,
  'boundary values accepted');
select is((select (size_w, size_d, spot_x, spot_y, faces)::text from public.gift_boxes where id = current_setting('test.box')::uuid),
          '(80,200,0,1,{})', 'boundaries stored, null faces become {}');

-- 수정에서 생략하면 기본값으로 -------------------------------------------------------------
select public.update_gift(current_setting('test.box')::uuid,
  '{"box_color":"blue","ribbon_color":"gold","letter":"처음 상태",
    "size":{"w":200,"d":80,"h":90},"faces":{"front":"a1111111-1111-4111-8111-111111111111.png"},"spot":{"x":0.1,"y":0.2},
    "letter_drawing_path":"00000000-0000-0000-0000-00000000000a/l.png","layout":{"a":1}}');
select public.update_gift(current_setting('test.box')::uuid, '{"box_color":"blue","ribbon_color":"gold","letter":"생략"}');
select is((select (size_w, size_d, size_h, faces, spot_x, spot_y)::text from public.gift_boxes where id = current_setting('test.box')::uuid),
          '(150,120,100,{},,)', 'update without new fields resets outside to defaults');
select is((select (letter_drawing_path, layout)::text from public.gift_box_contents where box_id = current_setting('test.box')::uuid),
          '(,)', 'update without new fields resets inside to null');

-- 모두 마니또 입장(_insert_gift_box 직접) 경로도 같은 검사를 쓴다
reset role;
select throws_ok($$ select public._insert_gift_box('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter":"입장","faces":{"front":"b2222222-2222-4222-8222-222222222222.png"}}') $$,
  'P0001', 'invalid_photo_path', 'internal insert validates faces too');
select lives_ok($$ select public._insert_gift_box('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'manito', null,
  '{"box_color":"red","ribbon_color":"gold","letter":"입장","size":{"w":100,"d":100,"h":100},"spot":{"x":0.5,"y":0.5}}') $$,
  'internal insert stores new fields');

-- 개봉 ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select public.update_gift(current_setting('test.box')::uuid,
  '{"box_color":"blue","ribbon_color":"gold","letter":"열어 보세요",
    "letter_drawing_path":"00000000-0000-0000-0000-00000000000a/l.png","layout":{"letter":{"paper":"line"}}}');

-- 저장소: 면 그림(gift-faces) ----------------------------------------------------------------
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata)
                   values ('gift-faces', 'd4444444-4444-4444-8444-444444444444.png', '00000000-0000-0000-0000-00000000000a',
                           '{"mimetype":"image/png","size":1000}') $$,
  'upload face as <uuid>.png at the bucket root');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata)
                    values ('gift-faces', 'f6666666-6666-4666-8666-666666666666.png', '00000000-0000-0000-0000-00000000000a',
                            '{"mimetype":"image/jpeg","size":1000}') $$,
  '42501', null, 'upload face that is not png denied');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata)
                    values ('gift-faces', 'f7777777-7777-4777-8777-777777777777.png', '00000000-0000-0000-0000-00000000000a',
                            '{"mimetype":"image/png","size":5242880}') $$,
  '42501', null, 'upload face over 1MB denied');
select lives_ok($$ update storage.objects set metadata = '{"mimetype":"image/png","size":2000}'
                    where bucket_id = 'gift-faces' and name = 'd4444444-4444-4444-8444-444444444444.png' $$,
  'replace face with another png allowed');
select throws_ok($$ update storage.objects set metadata = '{"mimetype":"image/gif","size":1000}'
                     where bucket_id = 'gift-faces' and name = 'd4444444-4444-4444-8444-444444444444.png' $$,
  '42501', null, 'replace face with non-png denied');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('gift-faces', '00000000-0000-0000-0000-00000000000a/f9.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload face into a folder (a path that names its owner) denied');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                    values ('gift-faces', 'e5555555-5555-4555-8555-555555555555.png', '00000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'upload face as someone else denied');
select is((select count(*)::int from storage.objects where bucket_id = 'gift-faces'), 3, 'owner sees only own faces, old and new');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-faces'), 0, 'no one lists others'' faces or their owner_id');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
reset role;
select is((select (public, file_size_limit, allowed_mime_types)::text from storage.buckets where id = 'gift-faces'),
          '(t,1048576,{image/png})', 'gift-faces is public, 1MB, png');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- 저장소: 편지지 그림(gift-photos) — 개봉 전에는 받는 사람도 못 읽는다 ------------------------------------
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
                   values ('gift-photos', '00000000-0000-0000-0000-00000000000a/l.png', '00000000-0000-0000-0000-00000000000a') $$,
  'upload letter drawing to own folder');
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 1, 'sender sees letter drawing');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 0, 'recipient cannot see letter drawing before open');

reset role;
update public.gift_rounds set open_at = now() - interval '1 second';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 1, 'recipient sees letter drawing after open');
select is(public.open_gift(current_setting('test.box')::uuid) ->> 'letter_drawing_path',
          '00000000-0000-0000-0000-00000000000a/l.png', 'open_gift returns letter_drawing_path');
select is(public.open_gift(current_setting('test.box')::uuid) -> 'layout', '{"letter":{"paper":"line"}}'::jsonb, 'open_gift returns layout');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'gift-photos'), 0, 'other member cannot see letter drawing');

-- 개봉된 상자의 면 그림은 보낸 사람도 바꾸거나 지울 수 없다 ---------------------------------------------
reset role;
update public.gift_boxes set faces = '{"front":"a1111111-1111-4111-8111-111111111111.png"}' where id = current_setting('test.box')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('storage.allow_delete_query', 'true', true);
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'gift-faces' and name like 'a1111111%' returning 1) select count(*)::int from d $$,
                  $$ values (0) $$, 'face of an opened box cannot be deleted');

select * from finish();
rollback;
