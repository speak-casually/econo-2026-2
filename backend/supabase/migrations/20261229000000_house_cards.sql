-- 토스 버전: 공개 트리를 없애고 카드를 그룹 안 친구의 집에 건다 (docs/superpowers/specs/2026-12-29-toss-house-cards-design.md)
-- 토스 전용 새 프로젝트에만 적용한다. 카드가 이미 있는 DB에서는 첫 문장(필수 열)이 실패하고, 한 트랜잭션이라 아무것도 바뀌지 않는다.
begin;

alter table public.tree_cards
  add column group_id uuid not null references public.groups (id) on delete cascade,
  add column house_id uuid not null references public.profiles (id) on delete cascade;  -- 집주인

-- 쓴 사람과 집주인이 모두 그 그룹의 멤버다. 멤버가 사라지면 쓴 카드와 받은 카드도 지워진다.
alter table public.tree_cards
  add constraint tree_cards_writer_member_fkey foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade,
  add constraint tree_cards_house_member_fkey foreign key (group_id, house_id)
    references public.group_members (group_id, user_id) on delete cascade,
  add constraint tree_cards_not_own_house check (user_id <> house_id);

-- 한 사람 한 장에서, 집마다 한 사람 한 장으로
alter table public.tree_cards drop constraint tree_cards_user_id_key;
alter table public.tree_cards add constraint tree_cards_one_per_house unique (group_id, house_id, user_id);
create index tree_cards_user_id_idx on public.tree_cards (user_id);
create index tree_cards_house_id_idx on public.tree_cards (house_id);

-- 건 뒤에 그룹과 집은 바꿀 수 없다: update 권한은 주지 않는다
grant insert (group_id, house_id) on public.tree_cards to authenticated;

-- 읽기: 그 그룹의 멤버만, 걸자마자. 숨긴 카드는 쓴 사람과 관리자만. 비로그인은 정책이 없어 0행이다.
-- 좋아요의 insert 정책은 안쪽 조회에 이 정책이 걸리므로 따로 고치지 않아도 멤버로 좁혀진다.
drop policy "tree_cards: visible unless hidden" on public.tree_cards;
create policy "tree_cards: group members read" on public.tree_cards
  for select to authenticated
  using (public.is_admin() or (public.is_group_member(group_id) and (not hidden or user_id = auth.uid())));

drop policy "tree_cards: owner hangs before tree deadline" on public.tree_cards;
create policy "tree_cards: member hangs before tree deadline" on public.tree_cards
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_group_member(group_id) and public.is_service_open()
              and now() < (select tree_deadline_at from public.app_config)
              and (drawing_path is null or public.is_own_card_image_path(drawing_path)));

-- 신고: 그룹 밖 사람에게는 있는 카드와 없는 카드가 똑같이 보인다. 카드 조건 말고는 그대로다.
create or replace function public.check_report_target() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if (new.target_type = 'card' and not exists (
        select 1 from public.tree_cards c
         where c.id = new.target_id and (public.is_admin() or exists (
           select 1 from public.group_members m where m.group_id = c.group_id and m.user_id = new.reporter_id))))
     or (new.target_type = 'profile' and not exists (select 1 from public.profiles where id = new.target_id)) then
    raise exception 'target_not_found';
  end if;
  if new.target_type = 'gift' then
    if not exists (select 1 from public.gift_boxes where id = new.target_id and recipient_id = new.reporter_id) then
      raise exception 'not_recipient';
    end if;
    if now() < (select open_at from public.app_config) then
      raise exception 'not_opened_yet';
    end if;
  end if;
  return new;
end;
$$;

-- 한 집의 카드는 최대 99장이라 앱이 한 번에 받아 그중에서 고른다
drop function public.random_tree_cards(int);

-- 지표 card_rate: 한 사람이 여러 장을 걸 수 있으므로 카드 수가 아니라 건 사람 수를 센다. 나머지는 그대로다.
create or replace function public.admin_metrics()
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
         (select count(distinct c.user_id) from public.tree_cards c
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

commit;
