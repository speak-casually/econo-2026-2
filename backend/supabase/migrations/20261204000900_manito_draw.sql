-- BE-10 마니또 추첨 (수동 실행)
-- 운영자가 마감 후 대시보드 SQL 편집기(postgres)에서 run_draw()를 부른다. 자동 실행(Cron)은 두지 않는다(기획 11/27).
-- 순서와 동률은 random() 대신 md5(시드 || id)로 정해 같은 시드면 어디서 돌려도 같은 결과가 나온다.

create table public.draws (
  group_id            uuid primary key references public.groups (id) on delete cascade,
  seed                bigint not null,
  assigned_box_ids    uuid[] not null default '{}',  -- 되돌릴 때 recipient_id를 비울 상자(BE-14 draw_undo)
  undelivered_box_ids uuid[] not null default '{}',  -- 받을 사람이 없어 비워 둔 상자(FE-09 미전달 안내)
  executed_at         timestamptz not null default now()
);

alter table public.draws enable row level security;
revoke all on public.draws from anon, authenticated;
-- 정책이 authenticated에만 있으므로 비로그인은 에러가 아니라 0행을 받는다.
-- seed는 열지 않는다. 시드가 있으면 _draw_group과 같은 계산으로 누가 누구에게 보냈는지 개봉 전에 알 수 있다.
-- assigned_box_ids도 운영자용(draw_undo)이라 열지 않는다.
grant select (group_id, undelivered_box_ids, executed_at) on public.draws to anon, authenticated;
create policy "draws: members read" on public.draws
  for select to authenticated using (public.is_group_member(group_id));

-- 한 그룹의 추첨 결과를 계산만 한다. 쓰지 않으므로 같은 시드로 몇 번을 불러도 같은 결과다.
-- 받는 사람이 null인 행은 미전달이다.
create function public._draw_group(p_group_id uuid, p_seed bigint)
  returns table (box_id uuid, recipient_id uuid)
  language plpgsql
  stable
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_box record;
  v_recipient uuid;
  v_drawn uuid[] := '{}';  -- 앞에서 배정한 마니또의 받는 사람(받은 수 계산용)
  v_boxes uuid[];
  v_senders uuid[];
  v_n int;
begin
  if (select g.all_manito from public.groups g where g.id = p_group_id) then
    -- 모두 마니또: 상자 주인을 한 줄로 세우고 다음 사람에게 준다. 마지막 사람은 첫 사람에게(하나의 순환).
    select array_agg(b.id order by md5(p_seed::text || c.sender_id::text), c.sender_id),
           array_agg(c.sender_id order by md5(p_seed::text || c.sender_id::text), c.sender_id)
      into v_boxes, v_senders
      from public.gift_boxes b
      join public.gift_box_contents c on c.box_id = b.id
     where b.group_id = p_group_id and b.kind = 'manito';

    v_n := coalesce(cardinality(v_boxes), 0);
    for i in 1..v_n loop
      box_id := v_boxes[i];
      recipient_id := case when v_n > 1 then v_senders[i % v_n + 1] end;
      return next;
    end loop;
    return;
  end if;

  -- 일반 그룹: 상자마다 후보 중 지금까지 받은 수가 가장 적은 멤버에게 준다.
  for v_box in
    select b.id, c.sender_id
      from public.gift_boxes b
      join public.gift_box_contents c on c.box_id = b.id
     where b.group_id = p_group_id and b.kind = 'manito'
     order by md5(p_seed::text || b.id::text), b.id
  loop
    -- 후보 = 멤버 − 보낸 사람 − 보낸 사람이 이 그룹에서 지정 선물을 보낸 멤버. 없으면 null(미전달).
    v_recipient := (
      select m.user_id
        from public.group_members m
       where m.group_id = p_group_id
         and m.user_id <> v_box.sender_id
         and not exists (
           select 1 from public.gift_boxes d
             join public.gift_box_contents dc on dc.box_id = d.id
            where d.group_id = p_group_id and d.kind = 'designated'
              and d.recipient_id = m.user_id and dc.sender_id = v_box.sender_id)
       order by (select count(*) from public.gift_boxes d
                  where d.group_id = p_group_id and d.kind = 'designated' and d.recipient_id = m.user_id)
                + cardinality(array_positions(v_drawn, m.user_id)),
                md5(p_seed::text || v_box.id::text || m.user_id::text),
                m.user_id
       limit 1);

    if v_recipient is not null then
      v_drawn := v_drawn || v_recipient;
    end if;
    box_id := v_box.id;
    recipient_id := v_recipient;
    return next;
  end loop;
end;
$$;
revoke execute on function public._draw_group(uuid, bigint) from public, anon, authenticated, service_role;

-- 추첨 기록이 없는 그룹을 모두 추첨한다. 한 번의 실행은 한 트랜잭션이다.
create function public.run_draw(p_seed bigint default null)
  returns table (group_id uuid, assigned int, undelivered int)
  language plpgsql
  security definer
  set search_path = ''
as $$
#variable_conflict use_column
declare
  v_group_id uuid;
  v_seed bigint;
  v_assigned uuid[];
  v_undelivered uuid[];
begin
  if now() < (select deadline_at from public.app_config) then
    raise exception 'draw_before_deadline';
  end if;

  -- 두 운영자가 동시에 실행해도 한 그룹을 두 번 추첨하지 않게 차례로 실행한다.
  -- 뒤 실행은 앞 실행이 커밋한 draws 행을 보고 그 그룹을 건너뛴다.
  lock table public.draws in share row exclusive mode;

  for v_group_id in
    select g.id from public.groups g
     where not exists (select 1 from public.draws d where d.group_id = g.id)
     order by g.id
  loop
    v_seed := coalesce(p_seed, floor(random() * 9007199254740991)::bigint);

    with r as (
      select * from public._draw_group(v_group_id, v_seed)
    ), upd as (
      update public.gift_boxes b set recipient_id = r.recipient_id
        from r
       where b.id = r.box_id and r.recipient_id is not null
      returning b.id
    )
    select coalesce((select array_agg(u.id order by u.id) from upd u), '{}'),
           coalesce((select array_agg(r.box_id order by r.box_id) from r where r.recipient_id is null), '{}')
      into v_assigned, v_undelivered;

    insert into public.draws (group_id, seed, assigned_box_ids, undelivered_box_ids)
    values (v_group_id, v_seed, v_assigned, v_undelivered);

    group_id := v_group_id;
    assigned := cardinality(v_assigned);
    undelivered := cardinality(v_undelivered);
    return next;
  end loop;
end;
$$;
-- 실행은 postgres(SQL 편집기)만. 클라이언트 역할과 service_role(Edge Function 키)에서는 회수한다.
revoke execute on function public.run_draw(bigint) from public, anon, authenticated, service_role;
