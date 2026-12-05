-- BE-13 지표와 관리자 기능
-- 다섯 함수 모두 security definer이고 첫 줄에서 관리자만 통과시킨다.
-- authenticated에 execute를 주는 이유: 일반 사용자는 42501이 아니라 `forbidden`을 받게 하려는 것이다. anon은 막는다.

-- 지표 -----------------------------------------------------------------------------------
-- 분모는 기획 11/27에 B로 확정됐으므로 basis는 언제나 'B'다.
-- 그룹 기반 지표(gift_sent_rate, groups_all_sent, groups_all_received, open_rate)는 일반·모두 마니또로 나누어
-- metric 이름 끝에 `_normal`·`_all_manito`를 붙인 두 줄로 돌려준다. 그룹 가설은 `_normal`만 본다.
-- 사용자 단위 지표(gift_sent_rate, open_rate)는 그 유형의 그룹에 속하고 그 그룹에서 보내거나 받은 사용자만 센다.
-- card_rate·group_join_rate는 그룹 유형과 무관해 한 줄이다.
-- 개봉률 마감 12/25 23:59는 app_config에 전용 열이 없고 걸기 마감(tree_deadline_at)과 같은 시각이라 그 열을 쓴다.
-- 운영자: 관리자 JWT, 또는 대시보드 SQL 편집기처럼 postgres로 직접 접속한 세션(SET ROLE 없음).
-- 명세는 FE-17 전까지 SQL 편집기에서 이 함수들을 부른다고 한다. API 요청은 항상 SET ROLE을 거치므로 role이 'none'일 수 없다.
create function public._is_operator() returns boolean
  language sql stable
  set search_path = ''
as $$
  select public.is_admin() or (session_user = 'postgres' and current_setting('role') = 'none');
$$;
revoke execute on function public._is_operator() from public, anon, authenticated;

create function public.admin_metrics()
  returns table (metric text, basis text, numerator int, denominator int)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public._is_operator() then
    raise exception 'forbidden';
  end if;

  return query
  with
    types(t) as (values ('normal'), ('all_manito')),
    grp as (
      select g.id, case when g.all_manito then 'all_manito' else 'normal' end as t,
             (select count(*) from public.group_members m where m.group_id = g.id) as n
        from public.groups g),
    mem as (
      select m.group_id, m.user_id, grp.t
        from public.group_members m join grp on grp.id = m.group_id),
    sent as (
      select distinct b.group_id, c.sender_id as user_id
        from public.gift_box_contents c join public.gift_boxes b on b.id = c.box_id),
    recv as (
      select distinct b.group_id, b.recipient_id as user_id
        from public.gift_boxes b where b.recipient_id is not null),
    opened as (
      select distinct b.group_id, b.recipient_id as user_id
        from public.gift_boxes b
       where b.recipient_id is not null and b.opened_at is not null
         and b.opened_at <= (select tree_deadline_at from public.app_config))
  select 'card_rate',
         'B',
         (select count(*) from public.tree_cards c
            join public.user_settings s on s.user_id = c.user_id and s.first_home_visit_at is not null)::int,
         (select count(*) from public.user_settings where first_home_visit_at is not null)::int
  union all
  select 'gift_sent_rate_' || types.t, 'B',
         (select count(distinct m.user_id) from mem m join sent s using (group_id, user_id) where m.t = types.t)::int,
         (select count(distinct m.user_id) from mem m where m.t = types.t)::int
    from types
  union all
  select 'groups_all_sent_' || types.t, 'B',
         (select count(*) from grp where grp.t = types.t and grp.n >= 2
            and not exists (select 1 from mem m where m.group_id = grp.id
                              and not exists (select 1 from sent s where s.group_id = m.group_id and s.user_id = m.user_id)))::int,
         (select count(*) from grp where grp.t = types.t and grp.n >= 2)::int
    from types
  union all
  select 'groups_all_received_' || types.t, 'B',
         (select count(*) from grp where grp.t = types.t and grp.n >= 2
            and exists (select 1 from public.draws d where d.group_id = grp.id)
            and not exists (select 1 from mem m where m.group_id = grp.id
                              and not exists (select 1 from recv r where r.group_id = m.group_id and r.user_id = m.user_id)))::int,
         (select count(*) from grp where grp.t = types.t and grp.n >= 2)::int
    from types
  union all
  select 'open_rate_' || types.t, 'B',
         (select count(distinct m.user_id) from mem m join opened o using (group_id, user_id) where m.t = types.t)::int,
         (select count(distinct m.user_id) from mem m where m.t = types.t)::int
    from types
  union all
  select 'group_join_rate', 'B',
         (select count(distinct user_id) from public.group_members)::int,
         (select count(*) from public.profiles)::int;
end;
$$;

-- 신고 목록 ---------------------------------------------------------------------------------
-- hidden: 카드는 tree_cards.hidden. 프로필은 admin_reset_profile로 초기화된 상태(닉네임 '숨김 사용자').
-- 선물은 숨김 수단을 두지 않는다(속은 받은 사람만 보므로 공개 노출이 없다). 항상 false.
create function public.admin_list_reports()
  returns table (target_type text, target_id uuid, report_count int, reason_counts jsonb,
                 first_reported_at timestamptz, last_reported_at timestamptz, preview text, hidden boolean)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public._is_operator() then
    raise exception 'forbidden';
  end if;

  return query
  with r as (
    select x.target_type, x.target_id, x.reason, count(*)::int as n,
           min(x.created_at) as first_at, max(x.created_at) as last_at
      from public.reports x
     group by x.target_type, x.target_id, x.reason),
  g as (
    select r.target_type, r.target_id,
           sum(r.n)::int as report_count,
           jsonb_object_agg(r.reason, r.n) as reason_counts,
           min(r.first_at) as first_reported_at,
           max(r.last_at) as last_reported_at
      from r group by r.target_type, r.target_id)
  select g.target_type, g.target_id, g.report_count, g.reason_counts,
         g.first_reported_at, g.last_reported_at,
         case g.target_type
           when 'card' then (select left(c.letter, 50) from public.tree_cards c where c.id = g.target_id)
           when 'profile' then (select p.nickname from public.profiles p where p.id = g.target_id)
           else g.target_id::text
         end,
         case g.target_type
           when 'card' then coalesce((select c.hidden from public.tree_cards c where c.id = g.target_id), false)
           when 'profile' then coalesce((select p.nickname = '숨김 사용자' from public.profiles p where p.id = g.target_id), false)
           else false
         end
    from g
   order by g.report_count desc, g.last_reported_at desc;
end;
$$;

-- 카드 숨김·해제 ----------------------------------------------------------------------------
create function public.admin_set_card_hidden(p_card_id uuid, p_hidden boolean) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if not public._is_operator() then
    raise exception 'forbidden';
  end if;
  -- 빈 값을 false로 읽으면 실수로 숨긴 카드가 다시 보인다
  if p_hidden is null then
    raise exception 'invalid_hidden';
  end if;

  update public.tree_cards set hidden = p_hidden where id = p_card_id;
  if not found then
    raise exception 'target_not_found';
  end if;
end;
$$;

-- 프로필 초기화 -----------------------------------------------------------------------------
-- 닉네임 마감 잠금 트리거는 current_user가 anon·authenticated일 때만 막는다.
-- 이 함수는 소유자 권한으로 돌므로 마감 뒤에도 통과한다. 올라간 사진 파일은 지우지 않는다(경로만 비운다).
create function public.admin_reset_profile(p_user_id uuid) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if not public._is_operator() then
    raise exception 'forbidden';
  end if;

  perform set_config('app.admin_reset', 'on', true);
  update public.profiles set nickname = '숨김 사용자', avatar_path = null where id = p_user_id;
  -- perform도 FOUND를 바꾸므로 update 바로 뒤에서 본다
  if not found then
    raise exception 'target_not_found';
  end if;
  perform set_config('app.admin_reset', '', true);
end;
$$;

-- 그룹 현황 ---------------------------------------------------------------------------------
create function public.admin_group_status()
  returns table (group_id uuid, name text, member_count int, box_count int, manito_count int, drawn_at timestamptz)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public._is_operator() then
    raise exception 'forbidden';
  end if;

  return query
  select g.id, g.name,
         (select count(*) from public.group_members m where m.group_id = g.id)::int,
         (select count(*) from public.gift_boxes b where b.group_id = g.id)::int,
         (select count(*) from public.gift_boxes b where b.group_id = g.id and b.kind = 'manito')::int,
         (select d.executed_at from public.draws d where d.group_id = g.id)
    from public.groups g
   order by g.created_at, g.id;
end;
$$;

revoke execute on function public.admin_metrics(), public.admin_list_reports(),
  public.admin_set_card_hidden(uuid, boolean), public.admin_reset_profile(uuid), public.admin_group_status()
  from public, anon;
grant execute on function public.admin_metrics(), public.admin_list_reports(),
  public.admin_set_card_hidden(uuid, boolean), public.admin_reset_profile(uuid), public.admin_group_status()
  to authenticated;

-- '숨김 사용자'는 관리자 초기화 표시라서 사용자가 고를 수 없다. 고를 수 있으면 신고된 사람이 스스로 처리된 것처럼 보인다.
-- admin_reset_profile만 트랜잭션 안에서 app.admin_reset을 켜고 바꾼다. complete_profile(definer)로 넣는 것도 막는다.
create function public.reserve_hidden_nickname() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.nickname = '숨김 사용자'
     and (tg_op = 'INSERT' or old.nickname is distinct from new.nickname)
     and coalesce(current_setting('app.admin_reset', true), '') <> 'on' then
    raise exception 'nickname_reserved';
  end if;
  return new;
end;
$$;
revoke execute on function public.reserve_hidden_nickname() from public, anon, authenticated;

create trigger profiles_reserve_hidden_nickname
  before insert or update of nickname on public.profiles
  for each row execute function public.reserve_hidden_nickname();
