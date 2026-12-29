-- 토스 버전: 카드 댓글과 댓글 좋아요. 누가 읽고 쓰는지는 카드의 RLS를 그대로 따른다(그 그룹의 멤버만).
begin;

create table public.card_comments (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid not null references public.tree_cards (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 100 and body ~ '[^[:space:]　]'),
  like_count int not null default 0 check (like_count >= 0),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index card_comments_card_id_idx on public.card_comments (card_id, created_at);
create index card_comments_user_id_idx on public.card_comments (user_id);

alter table public.card_comments enable row level security;
revoke all on public.card_comments from anon, authenticated;
-- 고치기는 없다. like_count·hidden·user_id는 열 권한으로 막는다.
grant select, insert (card_id, body), delete on public.card_comments to authenticated;

-- 안쪽 조회에 tree_cards의 RLS가 걸리므로, 카드를 못 읽는 사람은 댓글도 못 읽고 못 쓴다.
create policy "card_comments: readers of the card read" on public.card_comments
  for select to authenticated
  using (public.is_admin() or ((not hidden or user_id = auth.uid())
         and exists (select 1 from public.tree_cards c where c.id = card_id)));

-- 좋아요와 같은 때까지 쓴다
create policy "card_comments: readers of the card write" on public.card_comments
  for insert to authenticated
  with check (user_id = auth.uid()
              and public.is_service_open()
              and now() < (select react_deadline_at from public.app_config)
              and exists (select 1 from public.tree_cards c where c.id = card_id));

create policy "card_comments: writer deletes anytime" on public.card_comments
  for delete to authenticated
  using (user_id = auth.uid());

-- 금칙어: 편지와 댓글이 같은 규칙을 쓴다
create function public._has_banned_word(p_text text) returns boolean
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select exists (
    select 1 from public.banned_words w
     where position(lower(regexp_replace(w.word, '\s', '', 'g'))
                    in lower(regexp_replace(p_text, '\s', '', 'g'))) > 0);
$$;
revoke execute on function public._has_banned_word(text) from public, anon, authenticated;

create or replace function public.check_banned_words() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if public._has_banned_word(new.letter) then
    raise exception 'banned_word';
  end if;
  return new;
end;
$$;

-- 댓글은 1인 분당 10개
alter table public.write_events
  drop constraint write_events_kind_check,
  add constraint write_events_kind_check check (kind in ('save', 'report', 'inquiry', 'comment'));

create function public.check_comment() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  perform public.check_rate_limit('comment', 10, interval '1 minute');
  if public._has_banned_word(new.body) then
    raise exception 'banned_word';
  end if;
  return new;
end;
$$;

create trigger card_comments_check
  before insert on public.card_comments
  for each row execute function public.check_comment();

-- 카드 목록에 보이는 댓글 수. 숨긴 댓글은 세지 않는다.
alter table public.tree_cards
  add column comment_count int not null default 0 check (comment_count >= 0);

create function public.sync_comment_count() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_step int := 0;
begin
  if tg_op <> 'INSERT' and not old.hidden then v_step := v_step - 1; end if;
  if tg_op <> 'DELETE' and not new.hidden then v_step := v_step + 1; end if;
  if v_step <> 0 then
    update public.tree_cards set comment_count = comment_count + v_step where id = coalesce(new.card_id, old.card_id);
  end if;
  return null;
end;
$$;

create trigger card_comments_sync_count
  after insert or delete or update of hidden on public.card_comments
  for each row execute function public.sync_comment_count();

-- 댓글 좋아요 -------------------------------------------------------------------
create table public.comment_likes (
  comment_id uuid not null references public.card_comments (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index comment_likes_user_id_idx on public.comment_likes (user_id);

alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon, authenticated;
grant select, insert (comment_id), delete on public.comment_likes to authenticated;

-- 누가 눌렀는지는 누른 사람만 안다. 다른 사람에게는 수만 보인다.
create policy "comment_likes: liker reads" on public.comment_likes
  for select to authenticated
  using (user_id = auth.uid());

create policy "comment_likes: like visible comments" on public.comment_likes
  for insert to authenticated
  with check (user_id = auth.uid()
              and public.is_service_open()
              and now() < (select react_deadline_at from public.app_config)
              and exists (select 1 from public.card_comments c where c.id = comment_id));

create policy "comment_likes: liker cancels" on public.comment_likes
  for delete to authenticated
  using (user_id = auth.uid() and now() < (select react_deadline_at from public.app_config));

create function public.sync_comment_like_count() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.card_comments set like_count = like_count + 1 where id = new.comment_id;
  else
    update public.card_comments set like_count = like_count - 1 where id = old.comment_id;
  end if;
  return null;
end;
$$;

create trigger comment_likes_sync_like_count
  after insert or delete on public.comment_likes
  for each row execute function public.sync_comment_like_count();

-- 신고 ------------------------------------------------------------------------
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('card', 'profile', 'gift', 'comment'));

-- 댓글 조건 말고는 그대로다. 그룹 밖 사람에게는 있는 댓글과 없는 댓글이 똑같이 보인다.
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
    if now() < (select open_at from public.app_config) then
      raise exception 'not_opened_yet';
    end if;
  end if;
  return new;
end;
$$;

-- 댓글의 미리보기와 숨김 말고는 그대로다
create or replace function public.admin_list_reports()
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
           when 'comment' then (select c.body from public.card_comments c where c.id = g.target_id)
           when 'profile' then (select p.nickname from public.profiles p where p.id = g.target_id)
           else g.target_id::text
         end,
         case g.target_type
           when 'card' then coalesce((select c.hidden from public.tree_cards c where c.id = g.target_id), false)
           when 'comment' then coalesce((select c.hidden from public.card_comments c where c.id = g.target_id), false)
           when 'profile' then coalesce((select p.nickname = '숨김 사용자' from public.profiles p where p.id = g.target_id), false)
           else false
         end
    from g
   order by g.report_count desc, g.last_reported_at desc;
end;
$$;

create function public.admin_set_comment_hidden(p_comment_id uuid, p_hidden boolean) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if not public._is_operator() then
    raise exception 'forbidden';
  end if;
  if p_hidden is null then
    raise exception 'invalid_hidden';
  end if;

  update public.card_comments set hidden = p_hidden where id = p_comment_id;
  if not found then
    raise exception 'target_not_found';
  end if;
end;
$$;
revoke execute on function public.admin_set_comment_hidden(uuid, boolean) from public, anon;
grant execute on function public.admin_set_comment_hidden(uuid, boolean) to authenticated;

commit;
