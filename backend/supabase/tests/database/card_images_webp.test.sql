-- 카드 그림 WebP: 경로 확장자와 형식 검사가 png와 webp만 받는다
begin;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'),
  ('00000000-0000-0000-0000-00000000000b', '비');
insert into public.groups (id, name, created_by) values ('20000000-0000-0000-0000-0000000000f1', '우리', '00000000-0000-0000-0000-00000000000a');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b');
update public.app_config set service_open_at = now() - interval '1 day',
                             tree_deadline_at = now() + interval '1 day';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.webp', '00000000-0000-0000-0000-00000000000a') $$,
  'webp upload to own folder ok');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/22222222-2222-2222-2222-222222222222.gif', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'other extension denied');
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter, drawing_path)
  values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'tree', '웹피', '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.webp') $$,
  'webp drawing_path ok');
select throws_ok($$ update public.tree_cards set drawing_path = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.webp.png.gif'
  where user_id = auth.uid() $$,
  '42501', null, 'trailing extension denied');

reset role;
select ok(public.is_card_image_metadata('{"mimetype":"image/webp","size":30000}'), 'webp metadata ok');
select ok(public.is_card_image_metadata('{"mimetype":"image/png","size":30000}'), 'png metadata ok');
select ok(not public.is_card_image_metadata('{"mimetype":"image/gif","size":30000}'), 'gif metadata denied');

select * from finish();
rollback;
