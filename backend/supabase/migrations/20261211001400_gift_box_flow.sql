-- BE-17 선물상자 만들기 6단계: 크기·면 그림·트리 옆 위치(겉), 편지지 그림·안 배치(속)

-- 겉 ---------------------------------------------------------------------------------
alter table public.gift_boxes
  add column size_w smallint not null default 150 check (size_w between 80 and 200),
  add column size_d smallint not null default 120 check (size_d between 80 and 200),
  add column size_h smallint not null default 100 check (size_h between 80 and 200),
  add column faces jsonb not null default '{}'::jsonb
    check (jsonb_typeof(faces) = 'object'
           and faces - array['front', 'right', 'back', 'left', 'top'] = '{}'::jsonb
           and not jsonb_path_exists(faces, '$.* ? (@.type() != "string")')),
  add column spot_x real check (spot_x between 0 and 1),
  add column spot_y real check (spot_y between 0 and 1),
  add constraint gift_boxes_spot_both_or_none check ((spot_x is null) = (spot_y is null));

-- gift_boxes를 열 권한으로만 읽게 한 뒤(sender_privacy)에도 새 겉 열을 읽도록 열마다 준다. 표 전체 권한이 있으면 영향 없다.
grant select (size_w, size_d, size_h, faces, spot_x, spot_y) on public.gift_boxes to anon, authenticated;

-- 속 ---------------------------------------------------------------------------------
alter table public.gift_box_contents
  add column letter_drawing_path text,
  add column layout jsonb check (layout is null or (jsonb_typeof(layout) = 'object' and pg_column_size(layout) <= 8192));

-- 경로 검사 ----------------------------------------------------------------------------
-- '<보낸 사람 id>/<파일명>' 한 단계만. 하위 폴더나 '..'은 받지 않는다. 사진·편지지 그림이 같은 규칙을 쓴다.
create function public._is_own_flat_path(p_sender_id uuid, p_path text) returns boolean
  language sql immutable
  set search_path = ''
as $$
  select p_path ~ ('^' || p_sender_id::text || '/[^/]+$') and p_path not like '%..%';
$$;
revoke execute on function public._is_own_flat_path(uuid, text) from public, anon, authenticated;

-- 면 그림은 버킷 최상위의 '<uuid>.png'. 폴더를 두지 않는다. 겉(faces)은 멤버가 읽으므로 경로에 보낸 사람 id가 있으면 개봉 전에 드러난다.
-- Storage 정책에서도 쓰므로 authenticated가 실행할 수 있어야 한다.
create function public.is_gift_face_path(p_path text) returns boolean
  language sql immutable
  set search_path = ''
as $$
  select p_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$';
$$;

-- 다른 버킷에서 복사·이동해 온 행은 버킷의 크기·형식 제한을 거치지 않는다. 정책에서 다시 본다(is_card_image_metadata와 같은 방식).
create function public.is_gift_face_metadata(p_metadata jsonb) returns boolean
  language sql immutable
  set search_path = ''
as $$
  select coalesce(p_metadata ->> 'mimetype', 'image/png') = 'image/png'
     and coalesce((p_metadata ->> 'size')::bigint, 0) <= 1048576;
$$;

-- 겉의 새 필드(크기·면 그림·위치)를 검사해 저장할 값으로 바꾼다. 놓기·수정이 같은 규칙을 쓴다.
-- 모두 생략하거나 null이면 기본값이다. 범위는 위쪽 테이블 제약(23514)이 마지막으로 막는다.
create function public._parse_gift_outside(p_box jsonb,
                                           out size_w int, out size_d int, out size_h int,
                                           out faces jsonb, out spot_x real, out spot_y real)
  language plpgsql
  immutable
  set search_path = ''
as $$
declare
  v_size jsonb := coalesce(nullif(p_box -> 'size', 'null'), '{"w":150,"d":120,"h":100}');
  v_spot jsonb := nullif(p_box -> 'spot', 'null');
  v_faces jsonb := coalesce(nullif(p_box -> 'faces', 'null'), '{}');
  v_face record;
begin
  if jsonb_typeof(v_size) <> 'object'
     or jsonb_typeof(v_size -> 'w') is distinct from 'number'
     or jsonb_typeof(v_size -> 'd') is distinct from 'number'
     or jsonb_typeof(v_size -> 'h') is distinct from 'number'
     or (v_size ->> 'w')::numeric <> trunc((v_size ->> 'w')::numeric)
     or (v_size ->> 'd')::numeric <> trunc((v_size ->> 'd')::numeric)
     or (v_size ->> 'h')::numeric <> trunc((v_size ->> 'h')::numeric) then
    raise exception 'invalid_gift_box';
  end if;
  -- int에 넣기 전에 numeric으로 범위를 본다. 아주 큰 값도 캐스트 오류(22003)가 아니라 범위 위반으로 돌려준다
  if (v_size ->> 'w')::numeric not between 80 and 200
     or (v_size ->> 'd')::numeric not between 80 and 200
     or (v_size ->> 'h')::numeric not between 80 and 200 then
    raise exception 'size out of range' using errcode = '23514';
  end if;
  size_w := (v_size ->> 'w')::numeric;
  size_d := (v_size ->> 'd')::numeric;
  size_h := (v_size ->> 'h')::numeric;

  if jsonb_typeof(v_faces) <> 'object' then
    raise exception 'invalid_gift_box';
  end if;
  for v_face in select key, value from jsonb_each(v_faces) loop
    if v_face.key not in ('front', 'right', 'back', 'left', 'top') or jsonb_typeof(v_face.value) <> 'string' then
      raise exception 'invalid_gift_box';
    end if;
    if not public.is_gift_face_path(v_face.value #>> '{}') then
      raise exception 'invalid_photo_path';
    end if;
  end loop;
  faces := v_faces;

  if v_spot is not null then
    if jsonb_typeof(v_spot) <> 'object'
       or jsonb_typeof(v_spot -> 'x') is distinct from 'number'
       or jsonb_typeof(v_spot -> 'y') is distinct from 'number' then
      raise exception 'invalid_gift_box';
    end if;
    if (v_spot ->> 'x')::numeric not between 0 and 1 or (v_spot ->> 'y')::numeric not between 0 and 1 then
      raise exception 'spot out of range' using errcode = '23514';
    end if;
    -- 소수 넷째 자리로 반올림한다. 1e-50 같은 값이 real로 바뀌며 22003을 내지 않게 한다
    spot_x := round((v_spot ->> 'x')::numeric, 4);
    spot_y := round((v_spot ->> 'y')::numeric, 4);
  end if;
end;
$$;
revoke execute on function public._parse_gift_outside(jsonb) from public, anon, authenticated;

-- 속 파서에 편지지 그림·배치를 더한다. 반환 열이 바뀌어 지우고 다시 만든다.
-- 편지지 그림만 있는 상자는 내용이 없는 것으로 본다(편지 글·사진·음반 중 하나는 있어야 한다).
drop function public._parse_gift_contents(uuid, jsonb);
create function public._parse_gift_contents(p_sender_id uuid, p_box jsonb,
                                            out letter text, out photo_paths text[], out youtube_id text,
                                            out letter_drawing_path text, out layout jsonb)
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
     or coalesce(jsonb_typeof(p_box -> 'stickers'), 'null') not in ('array', 'null')
     or coalesce(jsonb_typeof(p_box -> 'layout'), 'null') not in ('object', 'null') then
    raise exception 'invalid_gift_box';
  end if;

  letter := case when p_box ->> 'letter' ~ '[^[:space:]　]' then p_box ->> 'letter' end;
  youtube_id := nullif(p_box ->> 'youtube_id', '');
  layout := nullif(p_box -> 'layout', 'null');

  if v_photos is null or jsonb_typeof(v_photos) = 'null' then
    v_photos := '[]'::jsonb;
  elsif jsonb_typeof(v_photos) <> 'array' then
    raise exception 'invalid_photo_path';
  end if;
  if exists (select 1 from jsonb_array_elements(v_photos) e where jsonb_typeof(e) <> 'string') then
    raise exception 'invalid_photo_path';
  end if;
  photo_paths := array(select jsonb_array_elements_text(v_photos));

  foreach v_path in array photo_paths loop
    if not public._is_own_flat_path(p_sender_id, v_path) then
      raise exception 'invalid_photo_path';
    end if;
  end loop;

  if coalesce(jsonb_typeof(p_box -> 'letter_drawing_path'), 'null') not in ('string', 'null') then
    raise exception 'invalid_photo_path';
  end if;
  letter_drawing_path := p_box ->> 'letter_drawing_path';
  if letter_drawing_path is not null and not public._is_own_flat_path(p_sender_id, letter_drawing_path) then
    raise exception 'invalid_photo_path';
  end if;

  if letter is null and cardinality(photo_paths) = 0 and youtube_id is null then
    raise exception 'empty_contents';
  end if;
end;
$$;
revoke execute on function public._parse_gift_contents(uuid, jsonb) from public, anon, authenticated;

-- 놓기·수정 -----------------------------------------------------------------------------
create or replace function public._insert_gift_box(p_group_id uuid, p_sender_id uuid, p_kind text, p_recipient_id uuid, p_box jsonb)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_box_id uuid;
  v_contents record;
  v_outside record;
begin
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
  v_outside := public._parse_gift_outside(p_box);

  insert into public.gift_boxes (group_id, recipient_id, kind, box_color, ribbon_color, stickers,
                                 size_w, size_d, size_h, faces, spot_x, spot_y)
  values (p_group_id,
          case when p_kind = 'designated' then p_recipient_id end,
          p_kind,
          p_box ->> 'box_color',
          p_box ->> 'ribbon_color',
          coalesce(nullif(p_box -> 'stickers', 'null'), '[]'),
          v_outside.size_w, v_outside.size_d, v_outside.size_h, v_outside.faces, v_outside.spot_x, v_outside.spot_y)
  returning id into v_box_id;

  insert into public.gift_box_contents (box_id, sender_id, letter, photo_paths, youtube_id, letter_drawing_path, layout)
  values (v_box_id, p_sender_id, v_contents.letter, v_contents.photo_paths, v_contents.youtube_id,
          v_contents.letter_drawing_path, v_contents.layout);

  return v_box_id;
end;
$$;

-- 새 필드를 생략하면 기본값으로 덮는다. 입력이 상자 전체를 대표한다.
create or replace function public.update_gift(p_box_id uuid, p_box jsonb) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_contents record;
  v_outside record;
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
  v_outside := public._parse_gift_outside(p_box);

  update public.gift_boxes
     set box_color = p_box ->> 'box_color',
         ribbon_color = p_box ->> 'ribbon_color',
         stickers = coalesce(nullif(p_box -> 'stickers', 'null'), '[]'),
         size_w = v_outside.size_w, size_d = v_outside.size_d, size_h = v_outside.size_h,
         faces = v_outside.faces, spot_x = v_outside.spot_x, spot_y = v_outside.spot_y
   where id = p_box_id;

  update public.gift_box_contents
     set letter = v_contents.letter,
         photo_paths = v_contents.photo_paths,
         youtube_id = v_contents.youtube_id,
         letter_drawing_path = v_contents.letter_drawing_path,
         layout = v_contents.layout,
         updated_at = now()
   where box_id = p_box_id;
end;
$$;

-- 개봉 ---------------------------------------------------------------------------------
create or replace function public.open_gift(p_box_id uuid) returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_box public.gift_boxes;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- 없는 상자와 남의 상자를 구분하지 않는다. 구분하면 상자 id가 있는지를 알려 주게 된다.
  select * into v_box from public.gift_boxes where id = p_box_id;
  if not found or v_box.recipient_id is distinct from v_uid then
    raise exception 'not_recipient';
  end if;
  if now() < (select open_at from public.app_config) then
    raise exception 'not_opened_yet';
  end if;

  -- 다시 열어도 처음 시각은 그대로다.
  update public.gift_boxes set opened_at = now()
   where id = p_box_id and opened_at is null
  returning * into v_box;
  if not found then
    select * into v_box from public.gift_boxes where id = p_box_id;
  end if;

  return (
    select jsonb_build_object(
             'box_id', v_box.id,
             'kind', v_box.kind,
             'opened_at', v_box.opened_at,
             'sender', jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar_path', p.avatar_path),
             'letter', c.letter,
             'photo_paths', to_jsonb(c.photo_paths),
             'youtube_id', c.youtube_id,
             'letter_drawing_path', c.letter_drawing_path,
             'layout', c.layout)
      from public.gift_box_contents c
      join public.profiles p on p.id = c.sender_id
     where c.box_id = v_box.id);
end;
$$;

-- 저장소 -------------------------------------------------------------------------------
-- 편지지 그림은 gift-photos에 사진과 같이 둔다. 읽기 정책에 그 경로를 더한다(속 RLS가 그대로 걸린다).
drop policy "gift-photos: uploader or opened recipient reads" on storage.objects;
create policy "gift-photos: uploader or opened recipient reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-photos'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or exists (select 1 from public.gift_box_contents c
                          where name = any (c.photo_paths) or name = c.letter_drawing_path)));

-- 면 그림은 공개 버킷. 경로는 폴더 없는 uuid라 추측할 수 없고 보낸 사람도 드러내지 않는다.
-- 경로 자체는 멤버만 읽는 gift_boxes에만 있다(card-images와 같은 방식). 본인 확인은 폴더 대신 owner_id로 한다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-faces', 'gift-faces', true, 1048576, array['image/png']);

-- 본인 select: Storage가 교체·삭제 때 기존 객체를 먼저 조회한다
create policy "gift-faces: owner selects" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text);
create policy "gift-faces: owner uploads before deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and public.is_gift_face_path(name) and public.is_gift_face_metadata(metadata)
              and public.is_service_open() and now() < (select deadline_at from public.app_config));
create policy "gift-faces: owner replaces before deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
         and now() < (select deadline_at from public.app_config))
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and public.is_gift_face_path(name) and public.is_gift_face_metadata(metadata)
              and now() < (select deadline_at from public.app_config));
create policy "gift-faces: owner deletes before deadline" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
         and now() < (select deadline_at from public.app_config));

create or replace function public.limit_uploads() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if new.bucket_id in ('gift-photos', 'gift-faces', 'avatars', 'card-images') then
    perform public.check_rate_limit_for(nullif(new.owner_id, '')::uuid, 'save', 10, interval '1 minute');
  end if;
  return new;
end;
$$;
