-- gift-faces 정책에 메타데이터 검사를 더하고, 겉 크기·위치 검사가 숫자 캐스트 오류로 새지 않게 고친다.

-- 다른 버킷에서 복사·이동해 온 행은 버킷의 크기·형식 제한을 거치지 않는다. 정책에서 다시 본다(is_card_image_metadata와 같은 방식).
create function public.is_gift_face_metadata(p_metadata jsonb) returns boolean
  language sql immutable
  set search_path = ''
as $$
  select coalesce(p_metadata ->> 'mimetype', 'image/png') = 'image/png'
     and coalesce((p_metadata ->> 'size')::bigint, 0) <= 1048576;
$$;

drop policy "gift-faces: owner uploads before deadline" on storage.objects;
drop policy "gift-faces: owner replaces before deadline" on storage.objects;
create policy "gift-faces: owner uploads before deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
              and public.is_gift_face_metadata(metadata)
              and public.is_service_open() and now() < (select deadline_at from public.app_config));
create policy "gift-faces: owner replaces before deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
         and now() < (select deadline_at from public.app_config))
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
              and public.is_gift_face_metadata(metadata)
              and now() < (select deadline_at from public.app_config));

create or replace function public._parse_gift_outside(p_sender_id uuid, p_box jsonb,
                                                      out size_w int, out size_d int, out size_h int,
                                                      out faces jsonb, out spot_x real, out spot_y real)
  language plpgsql
  stable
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
  -- int에 넣기 전에 numeric으로 범위를 본다. int를 넘는 값도 캐스트 오류(22003)가 아니라 범위 위반으로 돌려준다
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
    if not public._is_own_face(p_sender_id, v_face.value #>> '{}') then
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
    -- real로 바꿀 때 아주 작은 값은 underflow(22003)가 난다. 반올림하면 0이 된다
    spot_x := round((v_spot ->> 'x')::numeric, 4);
    spot_y := round((v_spot ->> 'y')::numeric, 4);
  end if;
end;
$$;
revoke execute on function public._parse_gift_outside(uuid, jsonb) from public, anon, authenticated;
