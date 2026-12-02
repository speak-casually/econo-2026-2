-- BE-15 직접 그리기 이미지 저장소: card-images 버킷과 tree_cards.drawing_path 소유 검사

-- 공개 버킷. 읽기는 공개 URL로 되므로(아바타와 같다) 비로그인 select 정책은 두지 않는다. 목록 조회를 열 필요가 없다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', true, 2097152, array['image/png']);

-- 본인 select: Storage가 교체·삭제 때 기존 객체를 먼저 조회한다(아바타와 같은 이유).
create policy "card-images: owner selects" on storage.objects
  for select to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- 올리기: 본인 폴더, 공개 후, 걸기 마감 전
create policy "card-images: owner uploads before tree deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_service_open() and now() < (select tree_deadline_at from public.app_config));

-- 바꾸기(이름 변경·덮어쓰기): 명세에 없지만 카드 수정이 걸기 마감 전이므로 같은 시각까지만 허용한다
create policy "card-images: owner replaces before tree deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text
         and now() < (select tree_deadline_at from public.app_config))
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text
              and now() < (select tree_deadline_at from public.app_config));

-- 지우기: 본인 폴더, 언제든
create policy "card-images: owner deletes anytime" on storage.objects
  for delete to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- drawing_path는 비어 있거나 본인 폴더 경로여야 한다
drop policy "tree_cards: owner hangs before tree deadline" on public.tree_cards;
create policy "tree_cards: owner hangs before tree deadline" on public.tree_cards
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_service_open()
              and now() < (select tree_deadline_at from public.app_config)
              and (drawing_path is null or drawing_path like auth.uid()::text || '/%'));

drop policy "tree_cards: owner edits before tree deadline" on public.tree_cards;
create policy "tree_cards: owner edits before tree deadline" on public.tree_cards
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_service_open()
              and now() < (select tree_deadline_at from public.app_config)
              and (drawing_path is null or drawing_path like auth.uid()::text || '/%'));
