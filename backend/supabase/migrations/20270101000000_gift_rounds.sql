-- 토스 버전: 그룹장이 개봉일을 정하고, 개봉일마다 회차를 만들어 선물과 추첨을 묶는다
-- (docs/superpowers/specs/2026-12-29-toss-group-open-date-design.md)
-- app_config에서는 service_open_at만 쓴다. 나머지 시각은 운영 지표와 연락처 확인(웹)이 읽어 남긴다.
begin;

-- 회차 ------------------------------------------------------------------------------------
-- 그룹에서 open_at이 가장 늦은 줄이 이번 회차다. 앞 회차가 열린 뒤에만 다음 회차를 만들므로 순서가 뒤집히지 않는다.
create table public.gift_rounds (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  open_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (group_id, open_at),
  unique (id, group_id)
);
alter table public.gift_rounds enable row level security;
revoke all on public.gift_rounds from anon, authenticated;
grant select (id, group_id, open_at) on public.gift_rounds to authenticated;
create policy "gift_rounds: members read" on public.gift_rounds
  for select to authenticated using (public.is_group_member(group_id));

-- 이미 있는 선물과 추첨은 그룹마다 회차 하나로 모은다. 개봉 시각은 지금까지 쓰던 전체 개봉 시각이다.
insert into public.gift_rounds (group_id, open_at)
select g.id, (select open_at from public.app_config) from public.groups g
 where exists (select 1 from public.gift_boxes b where b.group_id = g.id)
    or exists (select 1 from public.draws d where d.group_id = g.id);

alter table public.gift_boxes add column round_id uuid;
update public.gift_boxes b set round_id = r.id from public.gift_rounds r where r.group_id = b.group_id;
alter table public.gift_boxes
  alter column round_id set not null,
  add constraint gift_boxes_round_fkey foreign key (round_id, group_id)
    references public.gift_rounds (id, group_id) on delete cascade;
create index gift_boxes_round_id_idx on public.gift_boxes (round_id);
grant select (round_id) on public.gift_boxes to authenticated;

alter table public.draws add column round_id uuid;
update public.draws d set round_id = r.id from public.gift_rounds r where r.group_id = d.group_id;
alter table public.draws
  drop constraint draws_pkey,
  add primary key (round_id),
  add constraint draws_round_fkey foreign key (round_id, group_id)
    references public.gift_rounds (id, group_id) on delete cascade;
create index draws_group_id_idx on public.draws (group_id);
grant select (round_id) on public.draws to authenticated;

-- 읽기: 전체 개봉 시각 대신 그 선물이 속한 회차의 개봉 시각을 본다 -------------------------------
alter policy "gift_boxes: members read, manito locked until open" on public.gift_boxes
  using (public.is_group_member(group_id)
         and (kind = 'designated' or recipient_id = auth.uid()
              or round_id in (select r.id from public.gift_rounds r where r.open_at <= now())
              or public.is_gift_sender(id)));
alter policy "gift_box_contents: sender or opened recipient reads" on public.gift_box_contents
  using (sender_id = auth.uid()
         or exists (select 1 from public.gift_boxes b join public.gift_rounds r on r.id = b.round_id
                     where b.id = box_id and b.recipient_id = auth.uid() and r.open_at <= now()));
alter policy "gift_replies: recipient writes between open and react deadline" on public.gift_replies
  with check (exists (select 1 from public.gift_boxes b join public.gift_rounds r on r.id = b.round_id
                       where b.id = box_id and b.recipient_id = auth.uid() and r.open_at <= now()));
alter policy "gift_replies: recipient writes between open and react deadline" on public.gift_replies
  rename to "gift_replies: recipient writes once open";

-- 그룹장 ------------------------------------------------------------------------------------
-- 그룹을 만든 사람. 계정이 지워졌으면 남은 멤버 중 가장 먼저 들어온 사람. 멤버가 아니면 null을 받는다.
create function public.group_leader(p_group_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id
    from public.group_members m join public.groups g on g.id = m.group_id
   where m.group_id = p_group_id and public.is_group_member(p_group_id)
   order by (m.user_id = g.created_by) desc nulls last, m.joined_at, m.user_id
   limit 1;
$$;
revoke execute on function public.group_leader(uuid) from public, anon;
grant execute on function public.group_leader(uuid) to authenticated;

-- 추첨 ------------------------------------------------------------------------------------
-- 배정 방식은 그대로다. 그룹 전체 대신 한 회차의 선물만 보고, 개봉한 뒤 들어온 멤버에게는 주지 않는다.
drop function public.run_draw(bigint);
drop function public._draw_group(uuid, bigint);
create function public._draw_assign(p_round_id uuid, p_seed bigint)
returns table (box_id uuid, recipient_id uuid)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_round public.gift_rounds;
  v_box record;
  v_recipient uuid;
  v_drawn uuid[] := '{}';
  v_boxes uuid[];
  v_senders uuid[];
  v_n int;
begin
  select * into strict v_round from public.gift_rounds where id = p_round_id;
  if (select g.all_manito from public.groups g where g.id = v_round.group_id) then
    select array_agg(b.id order by md5(p_seed::text || c.sender_id::text), c.sender_id),
           array_agg(c.sender_id order by md5(p_seed::text || c.sender_id::text), c.sender_id)
      into v_boxes, v_senders
      from public.gift_boxes b
      join public.gift_box_contents c on c.box_id = b.id
     where b.round_id = p_round_id and b.kind = 'manito';

    v_n := coalesce(cardinality(v_boxes), 0);
    for i in 1..v_n loop
      box_id := v_boxes[i];
      recipient_id := case when v_n > 1 then v_senders[i % v_n + 1] end;
      return next;
    end loop;
    return;
  end if;

  for v_box in
    select b.id, c.sender_id
      from public.gift_boxes b
      join public.gift_box_contents c on c.box_id = b.id
     where b.round_id = p_round_id and b.kind = 'manito'
     order by md5(p_seed::text || b.id::text), b.id
  loop
    v_recipient := (
      select m.user_id
        from public.group_members m
       where m.group_id = v_round.group_id
         and m.user_id <> v_box.sender_id
         and m.joined_at < v_round.open_at
       order by exists (
                  select 1 from public.gift_boxes d
                    join public.gift_box_contents dc on dc.box_id = d.id
                   where d.round_id = p_round_id and d.kind = 'designated'
                     and d.recipient_id = m.user_id and dc.sender_id = v_box.sender_id),
                (select count(*) from public.gift_boxes d
                  where d.round_id = p_round_id and d.kind = 'designated' and d.recipient_id = m.user_id)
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

-- 개봉한 회차를 한 번만 추첨한다. 회차 줄을 잠가, 동시에 부르거나 선물을 저장하는 중이어도 차례로 한다.
create function public._draw_round(p_round_id uuid, p_seed bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_round public.gift_rounds;
  v_seed bigint := coalesce(p_seed, floor(random() * 9007199254740991)::bigint);
  v_assigned uuid[];
  v_undelivered uuid[];
begin
  select * into v_round from public.gift_rounds where id = p_round_id for update;
  if v_round.open_at is null or now() < v_round.open_at then
    raise exception 'not_opened_yet';
  end if;
  if exists (select 1 from public.draws where round_id = p_round_id) then
    return;
  end if;

  with r as (
    select * from public._draw_assign(p_round_id, v_seed)
  ), upd as (
    update public.gift_boxes b set recipient_id = r.recipient_id
      from r
     where b.id = r.box_id and r.recipient_id is not null
    returning b.id
  )
  select coalesce((select array_agg(u.id order by u.id) from upd u), '{}'),
         coalesce((select array_agg(r.box_id order by r.box_id) from r where r.recipient_id is null), '{}')
    into v_assigned, v_undelivered;

  insert into public.draws (round_id, group_id, seed, assigned_box_ids, undelivered_box_ids)
  values (p_round_id, v_round.group_id, v_seed, v_assigned, v_undelivered);
end;
$$;
revoke execute on function public._draw_assign(uuid, bigint) from public, anon, authenticated, service_role;
revoke execute on function public._draw_round(uuid, bigint) from public, anon, authenticated, service_role;

-- 개봉 시각이 지나고 멤버가 처음 들어올 때 화면이 부른다. 여러 번 불러도 결과가 같다.
create function public.draw_round(p_round_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.gift_rounds r where r.id = p_round_id and public.is_group_member(r.group_id)) then
    raise exception 'not_member';
  end if;
  perform public._draw_round(p_round_id);
end;
$$;
revoke execute on function public.draw_round(uuid) from public, anon;
grant execute on function public.draw_round(uuid) to authenticated;

-- 개봉일 정하기 -------------------------------------------------------------------------------
-- p_round_id가 있으면 그 회차의 날짜를 바꾸고, 없으면 새 회차를 만든다.
-- 화면이 본 상태가 옛것이거나 기기 시계가 틀릴 수 있어, 서버의 회차와 맞지 않으면 다른 쪽으로 넘어가지 않고 거절한다.
-- 넘어가면 방금 열린 선물이 방에서 치워지거나, 아직 열리지 않은 선물이 뒤로 밀린다.
create function public.set_open_date(p_group_id uuid, p_open_at timestamptz, p_round_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_round public.gift_rounds;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  -- 두 번 눌러도 회차가 둘 생기지 않게 그룹 줄을 잠근다. 멤버 참여도 같은 줄을 잠근다.
  perform 1 from public.groups where id = p_group_id for no key update;
  if public.group_leader(p_group_id) is distinct from auth.uid() then
    raise exception 'not_leader';
  end if;
  if p_open_at is null or p_open_at < now() + interval '10 minutes' or p_open_at > now() + interval '1 year' then
    raise exception 'invalid_open_date';
  end if;

  select * into v_round from public.gift_rounds where group_id = p_group_id order by open_at desc limit 1 for update;
  if p_round_id is not null then
    -- now()는 잠금을 기다리기 전의 시각이라, 기다리는 사이 열렸는지는 지금 시각으로 본다.
    if v_round.id is distinct from p_round_id or clock_timestamp() >= v_round.open_at
       or exists (select 1 from public.draws where round_id = v_round.id) then
      raise exception 'already_opened';
    end if;
    update public.gift_rounds set open_at = p_open_at where id = v_round.id;
    return v_round.id;
  end if;
  if now() < v_round.open_at then
    raise exception 'not_opened_yet';
  end if;

  -- 아무도 들어오지 않아 추첨 전인 회차를 두고 넘어가면 그 마니또 선물은 영영 전달되지 않는다.
  if v_round.id is not null then
    perform public._draw_round(v_round.id);
  end if;
  insert into public.gift_rounds (group_id, open_at) values (p_group_id, p_open_at) returning * into v_round;
  return v_round.id;
end;
$$;
revoke execute on function public.set_open_date(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.set_open_date(uuid, timestamptz, uuid) to authenticated;

-- 선물 쓰기: 회차가 열리기 전에만 ----------------------------------------------------------------
-- 회차 줄을 함께 잠가, 저장이 끝나기 전에 추첨하거나 추첨한 뒤에 저장되는 일이 없게 한다.
create function public._check_round_writable(p_round_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_open_at timestamptz;
begin
  select open_at into v_open_at from public.gift_rounds where id = p_round_id for share;
  if v_open_at is null then
    raise exception 'no_open_date';
  end if;
  if now() >= v_open_at or exists (select 1 from public.draws where round_id = p_round_id) then
    raise exception 'deadline_passed';
  end if;
end;
$$;
revoke execute on function public._check_round_writable(uuid) from public, anon, authenticated, service_role;

drop function public._insert_gift_box(uuid, uuid, text, uuid, jsonb);
CREATE OR REPLACE FUNCTION public._insert_gift_box(p_round_id uuid, p_sender_id uuid, p_kind text, p_recipient_id uuid, p_box jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_group_id uuid := (select group_id from public.gift_rounds where id = p_round_id);
  v_box_id uuid;
  v_contents record;
  v_outside record;
begin
  perform pg_advisory_xact_lock(hashtext(p_round_id::text || p_sender_id::text));

  if p_kind = 'designated' then
    if p_recipient_id is null
       or p_recipient_id = p_sender_id
       or not exists (select 1 from public.group_members where group_id = v_group_id and user_id = p_recipient_id) then
      raise exception 'invalid_recipient';
    end if;
    if exists (select 1 from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
                where b.round_id = p_round_id and b.kind = 'designated'
                  and b.recipient_id = p_recipient_id and c.sender_id = p_sender_id) then
      raise exception 'already_sent';
    end if;
  elsif p_kind = 'manito' then
    if exists (select 1 from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
                where b.round_id = p_round_id and b.kind = 'manito' and c.sender_id = p_sender_id) then
      raise exception 'already_sent';
    end if;
  end if;  -- 그 밖의 kind는 아래 insert에서 테이블 제약(23514)이 막는다

  v_contents := public._parse_gift_contents(p_sender_id, p_box);
  v_outside := public._parse_gift_outside(p_sender_id, p_box);

  insert into public.gift_boxes (round_id, group_id, recipient_id, kind, box_color, ribbon_color, stickers,
                                 size_w, size_d, size_h, faces, spot_x, spot_y)
  values (p_round_id, v_group_id,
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
$function$;

revoke execute on function public._insert_gift_box(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.place_gift(p_group_id uuid, p_kind text, p_recipient_id uuid, p_box jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_round_id uuid := (select id from public.gift_rounds where group_id = p_group_id order by open_at desc limit 1);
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
  perform public._check_round_writable(v_round_id);
  perform public.check_rate_limit('save', 10, interval '1 minute');

  return public._insert_gift_box(v_round_id, v_uid, p_kind, p_recipient_id, p_box);
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_gift(p_box_id uuid, p_box jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_contents record;
  v_outside record;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  perform public._check_round_writable((public._my_gift_box(p_box_id)).round_id);
  perform public.check_rate_limit('save', 10, interval '1 minute');
  v_contents := public._parse_gift_contents(v_uid, p_box);
  v_outside := public._parse_gift_outside(v_uid, p_box);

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
$function$;

CREATE OR REPLACE FUNCTION public.delete_gift(p_box_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_box public.gift_boxes;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  v_box := public._my_gift_box(p_box_id);
  perform public._check_round_writable(v_box.round_id);
  if v_box.kind = 'manito' and (select all_manito from public.groups where id = v_box.group_id) then
    raise exception 'manito_box_locked';
  end if;

  delete from public.gift_boxes where id = p_box_id;  -- 속은 on delete cascade로 함께 지워진다
end;
$function$;

CREATE OR REPLACE FUNCTION public.open_gift(p_box_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if now() < (select open_at from public.gift_rounds where id = v_box.round_id) then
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
$function$;

CREATE OR REPLACE FUNCTION public.check_report_target()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (new.target_type = 'card' and not exists (
        select 1 from public.tree_cards c
         where c.id = new.target_id and (public.is_admin() or exists (
           select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = new.reporter_id))))
     or (new.target_type = 'comment' and not exists (
        select 1 from public.card_comments k join public.tree_cards c on c.id = k.card_id
         where k.id = new.target_id and (public.is_admin() or exists (
           select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = new.reporter_id))))
     or (new.target_type = 'profile' and not exists (select 1 from public.profiles where id = new.target_id)) then
    raise exception 'target_not_found';
  end if;
  if new.target_type = 'gift' then
    if not exists (select 1 from public.gift_boxes where id = new.target_id and recipient_id = new.reporter_id) then
      raise exception 'not_recipient';
    end if;
    if now() < (select r.open_at from public.gift_rounds r join public.gift_boxes b on b.round_id = r.id where b.id = new.target_id) then
      raise exception 'not_opened_yet';
    end if;
  end if;
  return new;
end;
$function$;

-- 그룹 만들기와 참여: 마감이 없고, 마니또 그룹도 선물 없이 들어온다. 선물은 개봉일이 정해진 뒤 그룹 화면에서 보낸다 --------
drop function public.create_group(text, boolean, jsonb);
drop function public.join_group(text, jsonb);
drop function public._add_member(uuid, uuid, jsonb);
CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_all_manito boolean)
 RETURNS TABLE(group_id uuid, invite_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- 만든 사람은 바로 멤버가 되고, 그룹장으로 개봉일을 정한다.
  insert into public.group_members (group_id, user_id) values (v_group.id, v_uid);

  return query select v_group.id, v_group.invite_code;
end;
$function$;


CREATE OR REPLACE FUNCTION public.join_group(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- 이미 멤버면 에러 없이 그룹 id를 돌려준다. 정원 검사보다 먼저 본다(초대 링크를 다시 눌러도 그룹 홈으로 간다).
  if exists (select 1 from public.group_members where group_id = v_group.id and user_id = v_uid) then
    return v_group.id;
  end if;

  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  if (select count(*) from public.group_members where group_id = v_group.id) >= 100 then
    raise exception 'group_full';
  end if;

  insert into public.group_members (group_id, user_id) values (v_group.id, v_uid);
  return v_group.id;
end;
$function$;


-- 초대 화면에 다음 개봉일을 보여 준다. 정하지 않았거나 이미 열렸으면 null이다.
drop function public.get_invite(text);
CREATE OR REPLACE FUNCTION public.get_invite(p_code text)
 RETURNS TABLE(group_id uuid, name text, member_count integer, all_manito boolean, is_member boolean, open_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when m.is_member then g.id end,
         g.name,
         (select count(*)::int from public.group_members gm where gm.group_id = g.id),
         g.all_manito,
         m.is_member,
         (select max(r.open_at) from public.gift_rounds r where r.group_id = g.id and r.open_at > now())
    from public.groups g
   cross join lateral (
     select exists (select 1 from public.group_members gm
                     where gm.group_id = g.id and gm.user_id = auth.uid()) as is_member
   ) m
   where g.invite_code = p_code;
$function$;

CREATE OR REPLACE FUNCTION public.admin_group_status()
 RETURNS TABLE(group_id uuid, name text, member_count integer, box_count integer, manito_count integer, drawn_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         (select max(d.executed_at) from public.draws d where d.group_id = g.id)
    from public.groups g
   order by g.created_at, g.id;
end;
$function$;

-- 별명은 언제나 바꾼다. 전체 마감이 없어져 잠글 시각이 없다.
drop trigger profiles_lock_nickname_after_deadline on public.profiles;
drop function public.lock_nickname_after_deadline();

-- 파일: 개봉된 선물에 쓰인 이름에는 올리기, 바꾸기, 지우기를 모두 막는다 ------------------------------
-- 전체 마감이 막아 주던 것이다. 없으면 보낸 사람이 이미 연 선물의 사진을 바꾸거나 지울 수 있다.
-- 올리기도 막는 이유: 개봉 전에 지워 둔 이름으로 개봉 뒤에 다른 사진을 올릴 수 있다.
create function public.is_opened_gift_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.gift_box_contents c
      join public.gift_boxes b on b.id = c.box_id
      join public.gift_rounds r on r.id = b.round_id
     where c.sender_id = auth.uid() and r.open_at <= now()
       and (p_path = any (c.photo_paths) or p_path = c.letter_drawing_path
            or exists (select 1 from jsonb_each_text(b.faces) f where f.value = p_path)));
$$;
revoke execute on function public.is_opened_gift_file(text) from public, anon;
grant execute on function public.is_opened_gift_file(text) to authenticated;

drop policy "gift-photos: owner uploads before deadline" on storage.objects;
drop policy "gift-photos: owner replaces before deadline" on storage.objects;
drop policy "gift-photos: owner deletes before deadline" on storage.objects;
create policy "gift-photos: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_service_open()
              and not public.is_opened_gift_file(name));
create policy "gift-photos: owner replaces until open" on storage.objects for update to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text and not public.is_opened_gift_file(name))
  with check (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text and not public.is_opened_gift_file(name));
create policy "gift-photos: owner deletes until open" on storage.objects for delete to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = auth.uid()::text and not public.is_opened_gift_file(name));

drop policy "gift-faces: owner uploads before deadline" on storage.objects;
drop policy "gift-faces: owner replaces before deadline" on storage.objects;
drop policy "gift-faces: owner deletes before deadline" on storage.objects;
create policy "gift-faces: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
              and public.is_gift_face_metadata(metadata) and public.is_service_open()
              and not public.is_opened_gift_file(name));
create policy "gift-faces: owner replaces until open" on storage.objects for update to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text and not public.is_opened_gift_file(name))
  with check (bucket_id = 'gift-faces' and owner_id = auth.uid()::text
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
              and public.is_gift_face_metadata(metadata) and not public.is_opened_gift_file(name));
create policy "gift-faces: owner deletes until open" on storage.objects for delete to authenticated
  using (bucket_id = 'gift-faces' and owner_id = auth.uid()::text and not public.is_opened_gift_file(name));

commit;
