-- 그룹 정원 30명 → 100명. 바뀐 것은 정원 숫자뿐이고 나머지는 20261202000700의 join_group과 같다.
-- 프론트 GROUP_MEMBER_MAX(frontend/src/features/group/group.ts)와 같은 값이어야 한다.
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

  -- 그룹 행을 잠근 뒤 인원을 센다. 동시에 여러 명이 참여해도 한 명씩 차례로 세므로 101명이 되지 않는다.
  -- for no key update는 참여끼리만 막고, 같은 그룹을 가리키는 FK 검사(for key share)는 막지 않는다.
  select * into v_group from public.groups where invite_code = p_code for no key update;
  if not found then
    raise exception 'invite_not_found';
  end if;

  -- 이미 멤버면 에러 없이 그룹 id를 돌려준다. 정원·마감 검사보다 먼저 본다(초대 링크를 다시 눌러도 그룹 홈으로 간다). 넘긴 상자는 쓰지 않는다.
  if exists (select 1 from public.group_members where group_id = v_group.id and user_id = v_uid) then
    return v_group.id;
  end if;

  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  if now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  if (select count(*) from public.group_members where group_id = v_group.id) >= 100 then
    raise exception 'group_full';
  end if;

  perform public._add_member(v_group.id, v_uid, p_manito_box);
  return v_group.id;
end;
$$;
