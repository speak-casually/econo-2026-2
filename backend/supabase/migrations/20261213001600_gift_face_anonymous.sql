-- 면 그림 경로에서 보낸 사람 id를 뺀다.
-- 겉(gift_boxes.faces)은 개봉 전 마니또 받는 사람도 읽는데, 경로가 '<보낸 사람 id>/<uuid>.png'면 그 id가 누가 보냈는지 알려 준다.
-- 새 면 그림은 버킷 맨 위의 '<uuid>.png'이고, 누가 올렸는지는 Storage가 업로드 때 채우는 owner_id로 확인한다.

-- 면 그림 경로 검사: 보낸 사람이 올린 gift-faces 객체여야 한다. 예전 '<id>/<uuid>.png' 객체도 owner_id가 같아서,
-- 그림을 그대로 둔 채 예전 상자를 고쳐도 통과한다.
create function public._is_own_face(p_sender_id uuid, p_path text) returns boolean
  language sql stable
  set search_path = ''
as $$
  select exists (select 1 from storage.objects
                  where bucket_id = 'gift-faces' and name = p_path and owner_id = p_sender_id::text);
$$;
revoke execute on function public._is_own_face(uuid, text) from public, anon, authenticated;

-- 면 그림 검사만 바뀌었다. 테이블을 읽으므로 immutable이 아니라 stable이다.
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
  size_w := (v_size ->> 'w')::numeric;
  size_d := (v_size ->> 'd')::numeric;
  size_h := (v_size ->> 'h')::numeric;
  -- smallint 범위를 넘는 값은 캐스트 오류(22003)가 아니라 범위 위반으로 같이 돌려준다
  if size_w not between 80 and 200 or size_d not between 80 and 200 or size_h not between 80 and 200 then
    raise exception 'size out of range' using errcode = '23514';
  end if;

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
    spot_x := (v_spot ->> 'x')::numeric;
    spot_y := (v_spot ->> 'y')::numeric;
  end if;
end;
$$;
revoke execute on function public._parse_gift_outside(uuid, jsonb) from public, anon, authenticated;

-- 저장소: 폴더 대신 owner_id로 본인을 가린다 ------------------------------------------------------
-- select는 본인 객체만이다. 남의 객체가 목록에 보이면 이름과 owner_id가 같이 보여 같은 것을 알려 준다.
drop policy "gift-faces: owner selects" on storage.objects;
drop policy "gift-faces: owner uploads before deadline" on storage.objects;
drop policy "gift-faces: owner replaces before deadline" on storage.objects;
drop policy "gift-faces: owner deletes before deadline" on storage.objects;

-- 본인 select: Storage가 교체·삭제 때 기존 객체를 먼저 조회한다
create policy "gift-faces: owner selects" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text);
create policy "gift-faces: owner uploads before deadline" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
              and public.is_service_open() and now() < (select deadline_at from public.app_config));
create policy "gift-faces: owner replaces before deadline" on storage.objects
  for update to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
         and now() < (select deadline_at from public.app_config))
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
              and now() < (select deadline_at from public.app_config));
create policy "gift-faces: owner deletes before deadline" on storage.objects
  for delete to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
         and now() < (select deadline_at from public.app_config));
