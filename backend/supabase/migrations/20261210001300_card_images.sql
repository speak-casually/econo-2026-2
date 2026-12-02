-- BE-15 직접 그리기 이미지 저장소: card-images 버킷과 tree_cards.drawing_path 소유 검사

-- 공개 버킷. 읽기는 공개 URL로 되므로(아바타와 같다) 비로그인 select 정책은 두지 않는다. 목록 조회를 열 필요가 없다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', true, 2097152, array['image/png']);

-- 경로는 정확히 {본인 uid}/{uuid}.png. 접두사만 보면 '{uid}/../{남의 uid}/x.png'나 아무 이름(x.html)이 통과한다.
-- uid는 16진수와 '-'뿐이라 정규식에 그대로 넣어도 안전하다.
create function public.is_own_card_image_path(p_path text) returns boolean
  language sql stable
  set search_path = ''
as $$
  select p_path ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$');
$$;

-- 버킷의 2MB·png 제한은 올리기에만 걸린다. 다른 버킷에서 복사(copy)·이동(move)해 오면 그대로 들어오므로 정책에서도 본다.
-- 올리기 때 처음 넣는 행에는 metadata 값이 아직 없고 Storage가 update로 채운다. 그 update도 아래 바꾸기 정책을 거친다.
-- 그래서 값이 없으면 통과시키고, 값이 있으면(복사·이동, 채우는 update) 확인한다.
create function public.is_card_image_metadata(p_metadata jsonb) returns boolean
  language sql immutable
  set search_path = ''
as $$
  select coalesce(p_metadata ->> 'mimetype', 'image/png') = 'image/png'
     and coalesce((p_metadata ->> 'size')::bigint, 0) <= 2097152;
$$;

-- 본인 select: Storage가 교체·삭제 때 기존 객체를 먼저 조회한다(아바타와 같은 이유).
create policy "card-images: owner selects" on storage.objects
  for select to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- 올리기: 본인 폴더, 공개 후, 걸기 마감 전
create policy "card-images: owner uploads before tree deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-images' and public.is_own_card_image_path(name) and public.is_card_image_metadata(metadata)
              and public.is_service_open() and now() < (select tree_deadline_at from public.app_config));

-- 바꾸기(이름 변경·덮어쓰기): 명세에 없지만 카드 수정과 같은 때(공개 후, 걸기 마감 전)만 허용한다
create policy "card-images: owner replaces before tree deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text
         and public.is_service_open() and now() < (select tree_deadline_at from public.app_config))
  with check (bucket_id = 'card-images' and public.is_own_card_image_path(name) and public.is_card_image_metadata(metadata)
              and public.is_service_open() and now() < (select tree_deadline_at from public.app_config));

-- 지우기: 본인 폴더, 언제든
create policy "card-images: owner deletes anytime" on storage.objects
  for delete to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- drawing_path는 비어 있거나 본인 폴더의 {uuid}.png여야 한다
drop policy "tree_cards: owner hangs before tree deadline" on public.tree_cards;
create policy "tree_cards: owner hangs before tree deadline" on public.tree_cards
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_service_open()
              and now() < (select tree_deadline_at from public.app_config)
              and (drawing_path is null or public.is_own_card_image_path(drawing_path)));

drop policy "tree_cards: owner edits before tree deadline" on public.tree_cards;
create policy "tree_cards: owner edits before tree deadline" on public.tree_cards
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_service_open()
              and now() < (select tree_deadline_at from public.app_config)
              and (drawing_path is null or public.is_own_card_image_path(drawing_path)));
