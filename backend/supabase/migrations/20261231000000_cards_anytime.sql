-- 토스 버전: 카드·댓글·좋아요의 마감을 없애고, 같은 집에 하루 한 장씩 건다
-- (docs/superpowers/specs/2026-12-29-toss-cards-anytime-design.md)
-- app_config의 tree_deadline_at과 react_deadline_at은 남긴다. 선물 답장과 지표가 쓴다.
begin;

-- 집마다 한 사람 한 장에서, 집마다 한 사람 하루 한 장으로. 하루는 한국 시각 0시에 바뀐다.
alter table public.tree_cards drop constraint tree_cards_one_per_house;
create unique index tree_cards_one_per_house_day on public.tree_cards
  (group_id, house_id, user_id, ((created_at at time zone 'Asia/Seoul')::date));
-- 집의 카드를 최신순으로 나누어 받는다
create index tree_cards_house_latest_idx on public.tree_cards (group_id, house_id, created_at desc, id);

alter policy "tree_cards: member hangs before tree deadline" on public.tree_cards
  with check (user_id = auth.uid() and public.is_group_member(group_id) and public.is_service_open()
              and (drawing_path is null or public.is_own_card_image_path(drawing_path)));
alter policy "tree_cards: member hangs before tree deadline" on public.tree_cards rename to "tree_cards: member hangs";

alter policy "tree_cards: owner edits before tree deadline" on public.tree_cards
  with check (user_id = auth.uid() and public.is_service_open()
              and (drawing_path is null or public.is_own_card_image_path(drawing_path)));
alter policy "tree_cards: owner edits before tree deadline" on public.tree_cards rename to "tree_cards: owner edits";

drop policy "card-images: owner uploads before tree deadline" on storage.objects;
create policy "card-images: owner uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-images' and public.is_own_card_image_path(name) and public.is_card_image_metadata(metadata)
              and public.is_service_open());

drop policy "card-images: owner replaces before tree deadline" on storage.objects;
create policy "card-images: owner replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text and public.is_service_open())
  with check (bucket_id = 'card-images' and public.is_own_card_image_path(name) and public.is_card_image_metadata(metadata)
              and public.is_service_open());

alter policy "card_likes: like visible cards" on public.card_likes
  with check (user_id = auth.uid() and public.is_service_open()
              and exists (select 1 from public.tree_cards t where t.id = card_id));
alter policy "card_likes: liker cancels" on public.card_likes using (user_id = auth.uid());

alter policy "card_comments: readers of the card write" on public.card_comments
  with check (user_id = auth.uid() and public.is_service_open()
              and exists (select 1 from public.tree_cards c where c.id = card_id));

alter policy "comment_likes: like visible comments" on public.comment_likes
  with check (user_id = auth.uid() and public.is_service_open()
              and exists (select 1 from public.card_comments c where c.id = comment_id));
alter policy "comment_likes: liker cancels" on public.comment_likes using (user_id = auth.uid());

commit;
