-- BE-07 선물상자 놓기·수정·삭제, 사진 저장소
-- 겉(gift_boxes)에는 보낸 사람이 없어서 RLS로 "보낸 사람만 수정"을 표현할 수 없다. 쓰기는 모두 아래 RPC로 한다.

-- 속 내용 검사: 편지·사진·음반 중 하나 이상, 사진은 보낸 사람 폴더만 ---------------------------
create function public._check_gift_contents(p_sender_id uuid, p_box jsonb) returns void
  language plpgsql
  immutable
  set search_path = ''
as $$
declare
  v_path text;
begin
  if nullif(p_box ->> 'letter', '') is null
     and coalesce(jsonb_array_length(p_box -> 'photo_paths'), 0) = 0
     and nullif(p_box ->> 'youtube_id', '') is null then
    raise exception 'empty_contents';
  end if;

  for v_path in select jsonb_array_elements_text(coalesce(p_box -> 'photo_paths', '[]'::jsonb)) loop
    if v_path not like p_sender_id::text || '/_%' then
      raise exception 'invalid_photo_path';
    end if;
  end loop;
end;
$$;

-- 겉과 속 두 행을 한 번에 만든다. 내부용(BE-08 모두 마니또 입장도 쓴다). 클라이언트는 부를 수 없다.
-- 길이·형식(편지 1~1000자, 사진 5장, YouTube id, 스티커 20개)은 테이블 제약이 검사한다(23514).
create function public._insert_gift_box(p_group_id uuid, p_sender_id uuid, p_kind text, p_recipient_id uuid, p_box jsonb)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_box_id uuid;
begin
  -- 같은 보낸 사람이 같은 그룹에 동시에 놓으면 중복 검사를 둘 다 통과할 수 있다.
  -- 중복 기준이 겉(받는 사람)과 속(보낸 사람) 두 테이블에 걸쳐 unique 제약을 쓸 수 없으므로 보낸 사람별 잠금으로 줄 세운다.
  perform pg_advisory_xact_lock(hashtext(p_group_id::text || p_sender_id::text));

  if p_kind = 'designated' then
    if p_recipient_id is null
       or p_recipient_id = p_sender_id
       or not exists (select 1 from public.group_members where group_id = p_group_id and user_id = p_recipient_id) then
      raise exception 'invalid_recipient';
    end if;
    if exists (select 1 from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
                where b.group_id = p_group_id and b.kind = 'designated'
                  and b.recipient_id = p_recipient_id and c.sender_id = p_sender_id) then
      raise exception 'already_sent';
    end if;
  elsif p_kind = 'manito' then
    if exists (select 1 from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
                where b.group_id = p_group_id and b.kind = 'manito' and c.sender_id = p_sender_id) then
      raise exception 'already_sent';
    end if;
  end if;  -- 그 밖의 kind는 아래 insert에서 테이블 제약(23514)이 막는다

  perform public._check_gift_contents(p_sender_id, p_box);

  insert into public.gift_boxes (group_id, recipient_id, kind, box_color, ribbon_color, stickers)
  values (p_group_id,
          case when p_kind = 'designated' then p_recipient_id end,
          p_kind,
          p_box ->> 'box_color',
          p_box ->> 'ribbon_color',
          coalesce(p_box -> 'stickers', '[]'::jsonb))
  returning id into v_box_id;

  insert into public.gift_box_contents (box_id, sender_id, letter, photo_paths, youtube_id)
  values (v_box_id,
          p_sender_id,
          nullif(p_box ->> 'letter', ''),
          array(select jsonb_array_elements_text(p_box -> 'photo_paths')),
          nullif(p_box ->> 'youtube_id', ''));

  return v_box_id;
end;
$$;

revoke execute on function public._insert_gift_box(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public._check_gift_contents(uuid, jsonb) from public, anon, authenticated;

-- 놓기 -------------------------------------------------------------------------------
create function public.place_gift(p_group_id uuid, p_kind text, p_recipient_id uuid, p_box jsonb) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group_id and user_id = v_uid) then
    raise exception 'not_member';
  end if;
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  perform public.check_rate_limit('save', 10, interval '1 minute');

  return public._insert_gift_box(p_group_id, v_uid, p_kind, p_recipient_id, p_box);
end;
$$;

-- 보낸 사람 확인: 상자가 없거나 내가 보낸 것이 아니면 not_sender ---------------------------------
create function public._my_gift_box(p_box_id uuid) returns public.gift_boxes
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_box public.gift_boxes;
begin
  select b.* into v_box
    from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
   where b.id = p_box_id and c.sender_id = auth.uid();
  if not found then
    raise exception 'not_sender';
  end if;
  return v_box;
end;
$$;
revoke execute on function public._my_gift_box(uuid) from public, anon, authenticated;

-- 수정: 겉(색·리본·스티커)과 속(편지·사진·음반). 받는 사람과 종류는 바꾸지 않는다 ---------------------
create function public.update_gift(p_box_id uuid, p_box jsonb) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  perform public._my_gift_box(p_box_id);
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  perform public.check_rate_limit('save', 10, interval '1 minute');
  perform public._check_gift_contents(v_uid, p_box);

  update public.gift_boxes
     set box_color = p_box ->> 'box_color',
         ribbon_color = p_box ->> 'ribbon_color',
         stickers = coalesce(p_box -> 'stickers', '[]'::jsonb)
   where id = p_box_id;

  update public.gift_box_contents
     set letter = nullif(p_box ->> 'letter', ''),
         photo_paths = array(select jsonb_array_elements_text(p_box -> 'photo_paths')),
         youtube_id = nullif(p_box ->> 'youtube_id', ''),
         updated_at = now()
   where box_id = p_box_id;
end;
$$;

-- 삭제: 모두 마니또 그룹의 마니또 상자는 참여 조건이라 지울 수 없다 ---------------------------------
create function public.delete_gift(p_box_id uuid) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_box public.gift_boxes;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  v_box := public._my_gift_box(p_box_id);
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  if v_box.kind = 'manito' and (select all_manito from public.groups where id = v_box.group_id) then
    raise exception 'manito_box_locked';
  end if;

  delete from public.gift_boxes where id = p_box_id;  -- 속은 on delete cascade로 함께 지워진다
end;
$$;

-- 사진 저장소 (비공개, 5MB, JPEG·PNG·WebP) ------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-photos', 'gift-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- 읽기: 올린 본인, 그리고 그 경로를 photo_paths에 담은 속 행을 읽을 수 있는 사람.
-- 안쪽 조회에 gift_box_contents의 RLS가 그대로 걸리므로, 받는 사람은 개봉 후에만, 다른 멤버는 끝까지 못 읽는다.
create policy "gift-photos: uploader or opened recipient reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-photos'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or exists (select 1 from public.gift_box_contents c where name = any (c.photo_paths))));

-- 올리기·바꾸기·지우기: 본인 폴더, 공개 후 마감 전
create policy "gift-photos: owner uploads before deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_service_open() and now() < (select deadline_at from public.app_config));
create policy "gift-photos: owner replaces before deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
         and now() < (select deadline_at from public.app_config))
  with check (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "gift-photos: owner deletes before deadline" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
         and now() < (select deadline_at from public.app_config));

-- 사진·아바타 업로드도 분당 10회에 센다(기술 문서 4.9)
create function public.limit_uploads() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if new.bucket_id in ('gift-photos', 'avatars', 'card-images') then
    perform public.check_rate_limit('save', 10, interval '1 minute');
  end if;
  return new;
end;
$$;

create trigger storage_objects_limit_uploads
  before insert on storage.objects
  for each row execute function public.limit_uploads();
