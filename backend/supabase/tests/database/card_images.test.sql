-- BE-15 직접 그리기 이미지: card-images 버킷과 drawing_path 소유 검사
begin;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'),
  ('00000000-0000-0000-0000-00000000000b', '비');
update public.app_config set service_open_at = now() - interval '1 day',
                             tree_deadline_at = now() + interval '1 day';

select is((select row(public, file_size_limit::int, allowed_mime_types) from storage.buckets where id = 'card-images'),
  row(true, 2097152, array['image/png']::text[]), 'bucket: public, 2MB, png only');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/d1.png', '00000000-0000-0000-0000-00000000000a') $$,
  'upload to own folder before tree deadline');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000b/d1.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload to other folder denied');

-- drawing_path
select lives_ok($$ insert into public.tree_cards (template, letter) values ('tree', '그림 없음') $$, 'null drawing_path ok');
select lives_ok($$ update public.tree_cards set drawing_path = '00000000-0000-0000-0000-00000000000a/d1.png' where user_id = auth.uid() $$,
  'own-folder drawing_path on update ok');
select throws_ok($$ update public.tree_cards set drawing_path = '00000000-0000-0000-0000-00000000000b/d1.png' where user_id = auth.uid() $$,
  '42501', null, 'other folder drawing_path on update denied');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ insert into public.tree_cards (template, letter, drawing_path)
  values ('tree', '남의 그림', '00000000-0000-0000-0000-00000000000a/d1.png') $$,
  '42501', null, 'other folder drawing_path on insert denied');

-- 비로그인: 버킷이 공개라 공개 URL로 읽는다. 객체 행 조회는 열지 않았다(목록 노출 방지).
reset role;
select is((select public from storage.buckets where id = 'card-images'), true, 'anon reads via public URL (bucket public)');

-- 지우기: storage.objects 직접 delete는 보호 트리거가 막으므로 플래그를 켠다(Storage API가 하는 방식)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('storage.allow_delete_query', 'true', true);
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'card-images'
    and name = '00000000-0000-0000-0000-00000000000a/d1.png' returning 1) select count(*)::int from d $$,
  $$ values (0) $$, 'other user cannot delete');

-- 마감 후: 올리기는 거부, 지우기는 허용
reset role;
update public.app_config set tree_deadline_at = now() - interval '1 hour';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('storage.allow_delete_query', 'true', true);
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('card-images', '00000000-0000-0000-0000-00000000000a/d2.png', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'upload after tree deadline denied');
select results_eq($$ with u as (update storage.objects set name = '00000000-0000-0000-0000-00000000000a/d3.png'
    where bucket_id = 'card-images' and name = '00000000-0000-0000-0000-00000000000a/d1.png' returning 1) select count(*)::int from u $$,
  $$ values (0) $$, 'replace after tree deadline matches nothing');
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'card-images'
    and name = '00000000-0000-0000-0000-00000000000a/d1.png' returning 1) select count(*)::int from d $$,
  $$ values (1) $$, 'owner deletes after deadline');
select * from finish();
rollback;
