-- BE-07 선물상자 놓기·수정·삭제, 사진 저장소
-- 겉(gift_boxes)에는 보낸 사람이 없어서 RLS로 "보낸 사람만 수정"을 표현할 수 없다. 쓰기는 모두 아래 RPC로 한다.

-- GiftBoxInput을 한 번에 검사하고 속(편지·사진·음반)을 저장할 값으로 바꾼다. 놓기·수정이 같은 규칙을 쓴다.
-- 공백만 있는 편지는 없는 것으로, photo_paths·stickers가 null이면 []로 본다(JS 클라이언트는 null을 자주 보낸다).
create function public._parse_gift_contents(p_sender_id uuid, p_box jsonb,
                                            out letter text, out photo_paths text[], out youtube_id text)
  language plpgsql
  immutable
  set search_path = ''
as $$
declare
  v_photos jsonb := p_box -> 'photo_paths';
  v_path text;
begin
  if jsonb_typeof(p_box) is distinct from 'object'
     or jsonb_typeof(p_box -> 'box_color') is distinct from 'string'
     or jsonb_typeof(p_box -> 'ribbon_color') is distinct from 'string'
     or coalesce(jsonb_typeof(p_box -> 'stickers'), 'null') not in ('array', 'null') then
    raise exception 'invalid_gift_box';
  end if;

  letter := case when p_box ->> 'letter' ~ '[^[:space:]　]' then p_box ->> 'letter' end;
  youtube_id := nullif(p_box ->> 'youtube_id', '');

  if v_photos is null or jsonb_typeof(v_photos) = 'null' then
    v_photos := '[]'::jsonb;
  elsif jsonb_typeof(v_photos) <> 'array' then
    raise exception 'invalid_photo_path';
  end if;
  if exists (select 1 from jsonb_array_elements(v_photos) e where jsonb_typeof(e) <> 'string') then
    raise exception 'invalid_photo_path';
  end if;
  photo_paths := array(select jsonb_array_elements_text(v_photos));

  -- 경로는 '<보낸 사람 id>/<파일명>' 한 단계만. 하위 폴더나 '..'은 받지 않는다.
  foreach v_path in array photo_paths loop
    if v_path !~ ('^' || p_sender_id::text || '/[^/]+$') or v_path like '%..%' then
      raise exception 'invalid_photo_path';
    end if;
  end loop;

  if letter is null and cardinality(photo_paths) = 0 and youtube_id is null then
    raise exception 'empty_contents';
  end if;
end;
$$;

-- 인증·마감·횟수 검사가 없는 내부용. BE-08 모두 마니또 입장도 이 함수로 상자를 만든다.
-- 길이·형식(편지 1~1000자, 사진 5장, YouTube id, 스티커 20개)은 테이블 제약이 검사한다(23514).
create function public._insert_gift_box(p_group_id uuid, p_sender_id uuid, p_kind text, p_recipient_id uuid, p_box jsonb)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_box_id uuid;
  v_contents record;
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

  v_contents := public._parse_gift_contents(p_sender_id, p_box);

  insert into public.gift_boxes (group_id, recipient_id, kind, box_color, ribbon_color, stickers)
  values (p_group_id,
          case when p_kind = 'designated' then p_recipient_id end,
          p_kind,
          p_box ->> 'box_color',
          p_box ->> 'ribbon_color',
          coalesce(nullif(p_box -> 'stickers', 'null'), '[]'))
  returning id into v_box_id;

  insert into public.gift_box_contents (box_id, sender_id, letter, photo_paths, youtube_id)
  values (v_box_id, p_sender_id, v_contents.letter, v_contents.photo_paths, v_contents.youtube_id);

  return v_box_id;
end;
$$;

revoke execute on function public._insert_gift_box(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public._parse_gift_contents(uuid, jsonb) from public, anon, authenticated;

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

create function public.update_gift(p_box_id uuid, p_box jsonb) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_contents record;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  perform public._my_gift_box(p_box_id);
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  perform public.check_rate_limit('save', 10, interval '1 minute');
  v_contents := public._parse_gift_contents(v_uid, p_box);

  update public.gift_boxes
     set box_color = p_box ->> 'box_color',
         ribbon_color = p_box ->> 'ribbon_color',
         stickers = coalesce(nullif(p_box -> 'stickers', 'null'), '[]')
   where id = p_box_id;

  update public.gift_box_contents
     set letter = v_contents.letter,
         photo_paths = v_contents.photo_paths,
         youtube_id = v_contents.youtube_id,
         updated_at = now()
   where box_id = p_box_id;
end;
$$;

-- 모두 마니또 그룹의 마니또 상자는 참여 조건이라 지울 수 없다.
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-photos', 'gift-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- 읽기: 올린 본인, 그리고 그 경로를 photo_paths에 담은 속 행을 읽을 수 있는 사람.
-- 안쪽 조회에 gift_box_contents의 RLS가 그대로 걸리므로, 받는 사람은 개봉 후에만, 다른 멤버는 끝까지 못 읽는다.
create policy "gift-photos: uploader or opened recipient reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-photos'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or exists (select 1 from public.gift_box_contents c where name = any (c.photo_paths))));

create policy "gift-photos: owner uploads before deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_service_open() and now() < (select deadline_at from public.app_config));
create policy "gift-photos: owner replaces before deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
         and now() < (select deadline_at from public.app_config))
  with check (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
              and now() < (select deadline_at from public.app_config));
create policy "gift-photos: owner deletes before deadline" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text
         and now() < (select deadline_at from public.app_config));

-- 사진·아바타 업로드도 분당 10회에 센다(기술 문서 4.9)
-- 횟수 세기를 사용자 id를 받는 함수로 옮긴다. 카드·신고(BE-03)는 auth.uid()로, 업로드는 owner_id로 같은 기록을 쓴다.
create function public.check_rate_limit_for(p_user_id uuid, p_kind text, p_max int, p_window interval) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  -- 관리자 작업(postgres)이나 seed처럼 사용자가 없는 쓰기는 세지 않는다
  if p_user_id is null then
    return;
  end if;
  if (select count(*) from public.write_events
       where user_id = p_user_id and kind = p_kind and created_at > now() - p_window) >= p_max then
    raise exception 'rate_limited';
  end if;
  insert into public.write_events (user_id, kind) values (p_user_id, p_kind);
end;
$$;
revoke execute on function public.check_rate_limit_for(uuid, text, int, interval) from public, anon, authenticated;

create or replace function public.check_rate_limit(p_kind text, p_max int, p_window interval) returns void
  language sql
  security definer
  set search_path = ''
as $$
  select public.check_rate_limit_for(auth.uid(), p_kind, p_max, p_window);
$$;

-- Storage는 RLS를 사용자 권한으로 검사한 뒤, 행은 service_role로 쓴다. 그래서 트리거 안에서 auth.uid()는 비어 있고,
-- 업로드한 사용자는 owner_id에만 남는다(PR 리뷰에서 측정). service_role이 직접 올린 파일은 owner_id가 비어 있어 세지 않는다.
create function public.limit_uploads() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if new.bucket_id in ('gift-photos', 'avatars', 'card-images') then
    perform public.check_rate_limit_for(nullif(new.owner_id, '')::uuid, 'save', 10, interval '1 minute');
  end if;
  return new;
end;
$$;

create trigger storage_objects_limit_uploads
  before insert on storage.objects
  for each row execute function public.limit_uploads();
