-- BE-08 모두 마니또 참여
-- 멤버 행을 만드는 곳은 이 함수 하나다. 모두 마니또 그룹이면 상자도 같이 만들고, 하나라도 실패하면 함께 롤백된다.
create function public._add_member(p_group_id uuid, p_user_id uuid, p_manito_box jsonb) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id) values (p_group_id, p_user_id);

  if (select all_manito from public.groups where id = p_group_id) then
    if p_manito_box is null then
      raise exception 'manito_box_required';
    end if;
    perform public._insert_gift_box(p_group_id, p_user_id, 'manito', null, p_manito_box);
  end if;
end;
$$;
revoke execute on function public._add_member(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.create_group(p_name text, p_all_manito boolean, p_manito_box jsonb default null)
  returns table (group_id uuid, invite_code text)
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;

  -- 초대 코드는 테이블 기본값(무작위 8자)으로 만든다. 드물게 겹치면 다시 시도한다.
  for i in 1..5 loop
    begin
      insert into public.groups (name, all_manito, created_by)
      values (p_name, coalesce(p_all_manito, false), v_uid)
      returning * into v_group;
      exit;
    exception when unique_violation then
      if i = 5 then
        raise;
      end if;
    end;
  end loop;

  -- 만든 사람은 바로 멤버가 된다(모두 마니또면 상자와 함께). 방장 권한은 없다.
  perform public._add_member(v_group.id, v_uid, p_manito_box);

  return query select v_group.id, v_group.invite_code;
end;
$$;

create or replace function public.join_group(p_code text, p_manito_box jsonb default null) returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- 그룹 행을 잠근 뒤 인원을 센다. 동시에 여러 명이 참여해도 한 명씩 차례로 세므로 31명이 되지 않는다.
  select * into v_group from public.groups where invite_code = p_code for update;
  if not found then
    raise exception 'invite_not_found';
  end if;

  -- 이미 멤버면 에러 없이 그룹 id를 돌려준다. 정원·마감 검사보다 먼저 본다(상자는 건드리지 않는다).
  if exists (select 1 from public.group_members where group_id = v_group.id and user_id = v_uid) then
    return v_group.id;
  end if;

  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  if (select count(*) from public.group_members where group_id = v_group.id) >= 30 then
    raise exception 'group_full';
  end if;

  perform public._add_member(v_group.id, v_uid, p_manito_box);
  return v_group.id;
end;
$$;
