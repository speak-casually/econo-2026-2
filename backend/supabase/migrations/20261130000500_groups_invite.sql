-- BE-06 그룹 만들기·초대·참여
-- groups·group_members는 클라이언트가 직접 쓸 수 없다(BE-02). 아래 security definer 함수로만 만든다.

-- 그룹 이름: 보이는 글자가 하나는 있어야 한다. btrim은 일반 공백만 지우므로 탭·전각 공백만 있는 이름은 정규식으로 막는다(BE-01 닉네임과 같은 규칙).
alter table public.groups drop constraint groups_name_check;
alter table public.groups add constraint groups_name_check
  check (char_length(name) between 1 and 20 and name ~ '[^[:space:]　]');

create function public.create_group(p_name text, p_all_manito boolean, p_manito_box jsonb default null)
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

  if coalesce(p_all_manito, false) then
    if p_manito_box is null then
      raise exception 'manito_box_required';
    end if;
    -- ponytail: 상자와 함께 만드는 것은 BE-08에서 채운다(선물 쓰기 BE-07이 먼저 필요).
    raise exception 'manito_box_required';
  end if;

  -- 초대 코드는 테이블 기본값(무작위 8자)으로 만든다. 드물게 겹치면 다시 시도한다.
  for i in 1..5 loop
    begin
      insert into public.groups (name, all_manito, created_by)
      values (p_name, false, v_uid)
      returning * into v_group;
      exit;
    exception when unique_violation then
      if i = 5 then
        raise;
      end if;
    end;
  end loop;

  -- 만든 사람은 바로 멤버가 된다. 방장 권한은 없다.
  insert into public.group_members (group_id, user_id) values (v_group.id, v_uid);

  return query select v_group.id, v_group.invite_code;
end;
$$;

-- 초대 랜딩: 이름, 멤버 수, 모두 마니또 여부, 내가 멤버인지만 준다. 멤버 이름은 주지 않는다.
-- 비로그인도 부를 수 있다. 그룹 id는 이미 멤버일 때만 준다(멤버가 아니면 그룹 홈 주소를 알 필요가 없다).
create function public.get_invite(p_code text)
  returns table (group_id uuid, name text, member_count int, all_manito boolean, is_member boolean)
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select case when m.is_member then g.id end,
         g.name,
         (select count(*)::int from public.group_members gm where gm.group_id = g.id),
         g.all_manito,
         m.is_member
    from public.groups g
   cross join lateral (
     select exists (select 1 from public.group_members gm
                     where gm.group_id = g.id and gm.user_id = auth.uid()) as is_member
   ) m
   where g.invite_code = p_code;
$$;

grant execute on function public.get_invite(text) to anon, authenticated;

create function public.join_group(p_code text, p_manito_box jsonb default null) returns uuid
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

  -- 이미 멤버면 에러 없이 그룹 id를 돌려준다. 정원·마감 검사보다 먼저 본다(초대 링크를 다시 눌러도 그룹 홈으로 간다).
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

  if v_group.all_manito then
    -- ponytail: 상자와 함께 참여하는 것은 BE-08에서 채운다.
    raise exception 'manito_box_required';
  end if;

  insert into public.group_members (group_id, user_id) values (v_group.id, v_uid);
  return v_group.id;
end;
$$;
