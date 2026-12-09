-- BE-18 그룹 트리 꾸미기: 멤버마다 그룹별로 자기 트리(별·장식)를 하나 꾸민다.
-- 기본키는 따로 둔 id다. Realtime은 DELETE에 RLS를 걸지 못하고 기본키를 실어 보내므로, (group_id, user_id)가
-- 기본키면 그룹 밖 구독자에게 누가 어느 그룹 멤버인지 새어 나간다.
-- 멤버 행을 가리키므로 그룹을 나가거나 그룹·계정이 지워지면 트리도 함께 지워진다.
create table public.group_trees (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null,
  user_id    uuid not null,
  -- 별·장식 id는 프론트 카탈로그 id 모양(소문자·숫자·하이픈)만 받는다
  star       text check (star ~ '^[a-z0-9-]{1,40}$'),
  ornaments  jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  unique (group_id, user_id),
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade,
  -- 장식 수 상한은 형식 검사를 우회한 쓰기에도 막히도록 테이블에서 한 번 더 건다
  check (jsonb_typeof(ornaments) = 'array' and jsonb_array_length(ornaments) <= 30)
);

alter table public.group_trees enable row level security;
revoke all on public.group_trees from anon, authenticated;
-- anon에도 select를 준다. 정책이 authenticated에만 있으므로 비로그인은 에러가 아니라 0행을 받는다.
grant select on public.group_trees to anon, authenticated;
create policy "group_trees: members read" on public.group_trees
  for select to authenticated using (public.is_group_member(group_id));
-- 쓰기 정책은 두지 않는다. save_group_tree만 쓴다.

-- 트리 저장은 선물 저장('save')과 따로 센다. 같이 세면 트리를 꾸미다 선물을 못 놓는다.
alter table public.write_events drop constraint write_events_kind_check,
  add constraint write_events_kind_check check (kind in ('save', 'report', 'tree'));

create function public.save_group_tree(p_group_id uuid, p_tree jsonb) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_star jsonb;
  v_orn jsonb;
  o jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group_id and user_id = v_uid) then
    raise exception 'not_member';
  end if;
  if now() >= (select open_at from public.app_config) then
    raise exception 'tree_locked';
  end if;
  perform public.check_rate_limit('tree', 10, interval '1 minute');

  if jsonb_typeof(p_tree) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_tree) k where k not in ('star', 'ornaments')) then
    raise exception 'invalid_tree';
  end if;
  v_star := p_tree -> 'star';
  v_orn := coalesce(p_tree -> 'ornaments', '[]'::jsonb);
  if (jsonb_typeof(v_star) not in ('string', 'null') and v_star is not null)
     or (p_tree ->> 'star') !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'invalid_tree';
  end if;
  if jsonb_typeof(v_orn) is distinct from 'array' or jsonb_array_length(v_orn) > 30 then
    raise exception 'invalid_tree';
  end if;
  for o in select value from jsonb_array_elements(v_orn) loop
    if jsonb_typeof(o) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(o) k where k not in ('id', 'x', 'y'))
       or jsonb_typeof(o -> 'id') is distinct from 'string' or (o ->> 'id') !~ '^[a-z0-9-]{1,40}$'
       or jsonb_typeof(o -> 'x') is distinct from 'number' or jsonb_typeof(o -> 'y') is distinct from 'number'
       or (o ->> 'x')::numeric not between 0 and 1 or (o ->> 'y')::numeric not between 0 and 1 then
      raise exception 'invalid_tree';
    end if;
  end loop;

  insert into public.group_trees (group_id, user_id, star, ornaments, updated_at)
  values (p_group_id, v_uid, p_tree ->> 'star', v_orn, now())
  on conflict (group_id, user_id) do update
    set star = excluded.star, ornaments = excluded.ornaments, updated_at = now();
end;
$$;
revoke execute on function public.save_group_tree(uuid, jsonb) from public, anon;
grant execute on function public.save_group_tree(uuid, jsonb) to authenticated;

alter publication supabase_realtime add table public.group_trees;
