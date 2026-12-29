-- BE-15 직접 그리기 이미지: card-images 버킷과 drawing_path 소유 검사
begin;
select plan(17);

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

select is((select row(public, file_size_limit::int, allowed_mime_types) from storage.buckets where id = 'card-images'),
  row(true, 2097152, array['image/png', 'image/webp']::text[]), 'bucket: public, 2MB, png or webp');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png', '00000000-0000-0000-0000-00000000000a') $$,
  'upload to own folder before tree deadline');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000b/11111111-1111-1111-1111-111111111111.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload to other folder denied');
-- 경로는 정확히 {uid}/{uuid}.png
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/x.html', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'non-uuid name denied');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/../00000000-0000-0000-0000-00000000000b/11111111-1111-1111-1111-111111111111.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'traversal name denied');

-- drawing_path
select lives_ok($$ insert into public.tree_cards (group_id, house_id, template, letter) values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000b', 'tree', '그림 없음') $$, 'null drawing_path ok');
select lives_ok($$ update public.tree_cards set drawing_path = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png' where user_id = auth.uid() $$,
  'own-folder drawing_path on update ok');
select throws_ok($$ update public.tree_cards set drawing_path = '00000000-0000-0000-0000-00000000000b/11111111-1111-1111-1111-111111111111.png' where user_id = auth.uid() $$,
  '42501', null, 'other folder drawing_path on update denied');
select throws_ok($$ update public.tree_cards set drawing_path = '00000000-0000-0000-0000-00000000000a/../00000000-0000-0000-0000-00000000000b/11111111-1111-1111-1111-111111111111.png' where user_id = auth.uid() $$,
  '42501', null, 'traversal drawing_path denied');

-- 공개 전에는 바꾸기도 막힌다
reset role;
update public.app_config set service_open_at = now() + interval '1 day';
set local role authenticated;
select results_eq($$ with u as (update storage.objects set name = '00000000-0000-0000-0000-00000000000a/22222222-2222-2222-2222-222222222222.png'
    where bucket_id = 'card-images' and name = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'replace before service open matches nothing');
reset role;
update public.app_config set service_open_at = now() - interval '1 day';
set local role authenticated;
select throws_ok($$ update storage.objects set name = '00000000-0000-0000-0000-00000000000a/x.html'
    where bucket_id = 'card-images' and name = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png' $$,
  '42501', null, 'rename to non-uuid name denied');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ insert into public.tree_cards (group_id, house_id, template, letter, drawing_path)
  values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', 'tree', '남의 그림', '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png') $$,
  '42501', null, 'other folder drawing_path on insert denied');

-- 비로그인: 버킷이 공개라 공개 URL로 읽는다. 객체 행 조회는 열지 않았다(목록 노출 방지).
reset role;
select is((select public from storage.buckets where id = 'card-images'), true, 'anon reads via public URL (bucket public)');

-- 지우기: storage.objects 직접 delete는 보호 트리거가 막으므로 플래그를 켠다(Storage API가 하는 방식)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('storage.allow_delete_query', 'true', true);
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'card-images'
    and name = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png' returning 1) select count(*)::int from d $$,
  $$ values (0) $$, 'other user cannot delete');

-- 마감 후: 올리기는 거부, 지우기는 허용
reset role;
update public.app_config set tree_deadline_at = now() - interval '1 hour';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('storage.allow_delete_query', 'true', true);
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/22222222-2222-2222-2222-222222222222.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload after tree deadline denied');
select results_eq($$ with u as (update storage.objects set name = '00000000-0000-0000-0000-00000000000a/33333333-3333-3333-3333-333333333333.png'
    where bucket_id = 'card-images' and name = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'replace after tree deadline matches nothing');
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'card-images'
    and name = '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.png' returning 1) select count(*)::int from d $$,
  $$ values (1) $$, 'owner deletes after deadline');
select * from finish();
rollback;
