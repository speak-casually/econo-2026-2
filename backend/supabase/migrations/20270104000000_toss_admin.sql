-- 토스 버전 운영: 앱 안의 관리 화면에서 문의에 답하고, 신고된 선물을 숨기고, 새 신고·문의를 Discord로 알린다.
-- 설계: docs/superpowers/specs/2027-01-02-toss-admin-design.md
begin;

-- 문의 ---------------------------------------------------------------------------------------
-- 사용자 메시지의 read_at은 운영진이 처리한 시각이다. 비어 있는 것이 하나라도 있으면 답할 것이 남은 대화다.
create function public.admin_list_inquiries()
  returns table (user_id uuid, nickname text, last_body text, last_at timestamptz, waiting boolean)
  language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public._is_operator() then raise exception 'forbidden'; end if;
  -- ponytail: 최근 200개 대화만. 더 쌓이면 페이지를 나눈다. 답할 것이 먼저라 밀려나지 않는다.
  return query
  select t.user_id, p.nickname, left(t.body, 50), t.created_at, t.waiting
    from (select distinct on (m.user_id) m.user_id, m.body, m.created_at,
                 exists (select 1 from public.inquiry_messages w
                          where w.user_id = m.user_id and w.sender = 'user' and w.read_at is null) as waiting
            from public.inquiry_messages m order by m.user_id, m.id desc) t
    join public.profiles p on p.id = t.user_id
   order by t.waiting desc, t.created_at desc
   limit 200;
end;
$$;

-- 한 사람과의 대화. 최근 500개를 오래된 순으로.
create function public.admin_get_inquiry(p_user_id uuid)
  returns table (id bigint, sender text, body text, created_at timestamptz, read_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public._is_operator() then raise exception 'forbidden'; end if;
  return query
  select m.id, m.sender, m.body, m.created_at, m.read_at
    from (select * from public.inquiry_messages x where x.user_id = p_user_id order by x.id desc limit 500) m
   order by m.id;
end;
$$;

-- p_last_id까지를 처리한 것으로 둔다. 운영자가 보지 못한, 그 뒤에 온 메시지는 남는다.
create function public.admin_close_inquiry(p_user_id uuid, p_last_id bigint) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not public._is_operator() then raise exception 'forbidden'; end if;
  update public.inquiry_messages set read_at = now()
   where user_id = p_user_id and sender = 'user' and read_at is null and id <= p_last_id;
end;
$$;

create function public.admin_reply_inquiry(p_user_id uuid, p_body text, p_last_id bigint) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_body text := btrim(p_body, E' \t\r\n　');
begin
  if not public._is_operator() then raise exception 'forbidden'; end if;
  if v_body is null or char_length(v_body) not between 1 and 1000 or v_body !~ '[^[:space:]　]' then
    raise exception 'invalid_body';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'target_not_found'; end if;
  insert into public.inquiry_messages (user_id, sender, body) values (p_user_id, 'admin', v_body);
  perform public.admin_close_inquiry(p_user_id, p_last_id);
end;
$$;

-- 선물 숨김 -----------------------------------------------------------------------------------
-- 받은 사람에게 내용을 가린다. 사진 파일의 읽기 정책도 이 정책을 거친다. 운영자에게 내용을 보여 주지는 않는다.
alter table public.gift_box_contents add column hidden boolean not null default false;
alter policy "gift_box_contents: sender or opened recipient reads" on public.gift_box_contents
  using (sender_id = auth.uid()
         or (not hidden
             and exists (select 1 from public.gift_boxes b join public.gift_rounds r on r.id = b.round_id
                          where b.id = box_id and b.recipient_id = auth.uid() and r.open_at <= now())));

-- 숨긴 선물은 내용 대신 안내 한 줄을 준다. 나머지는 그대로다.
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
             'letter', case when c.hidden then '운영진이 숨긴 선물이에요' else c.letter end,
             'photo_paths', case when c.hidden then '[]'::jsonb else to_jsonb(c.photo_paths) end,
             'youtube_id', case when not c.hidden then c.youtube_id end,
             'letter_drawing_path', case when not c.hidden then c.letter_drawing_path end,
             'layout', case when not c.hidden then c.layout end)
      from public.gift_box_contents c
      join public.profiles p on p.id = c.sender_id
     where c.box_id = v_box.id);
end;
$function$;

create function public.admin_set_gift_hidden(p_box_id uuid, p_hidden boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not public._is_operator() then raise exception 'forbidden'; end if;
  if p_hidden is null then raise exception 'invalid_hidden'; end if;
  update public.gift_box_contents set hidden = p_hidden where box_id = p_box_id;
  if not found then raise exception 'target_not_found'; end if;
end;
$$;

-- 선물의 숨김 말고는 그대로다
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
           when 'gift' then coalesce((select c.hidden from public.gift_box_contents c where c.box_id = g.target_id), false)
           else false
         end
    from g
   order by g.report_count desc, g.last_reported_at desc;
end;
$$;

-- Discord 알림 -------------------------------------------------------------------------------
-- 주소는 Vault의 discord_webhook_url. 없으면 아무것도 하지 않는다. 내용, 별명, id는 보내지 않는다.
-- 알림이 실패해도 신고와 문의는 저장된다.
create function public._notify_discord(p_text text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'discord_webhook_url');
begin
  if v_url is null then return; end if;
  perform net.http_post(url := v_url, body := jsonb_build_object('content', p_text), timeout_milliseconds := 5000);
exception when others then
  raise warning 'discord notice failed: %', sqlstate;
end;
$$;

-- 답을 기다리는 대화에 이어 쓴 글과, 이미 신고된 대상의 신고는 다시 알리지 않는다.
create function public.notify_new_inquiry() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.sender = 'user' and not exists (
       select 1 from public.inquiry_messages
        where user_id = new.user_id and sender = 'user' and read_at is null and id < new.id) then
    perform public._notify_discord('새 문의가 왔어요. 앱의 마이 > 관리 화면에서 확인해 주세요.');
  end if;
  return null;
end;
$$;
create trigger inquiry_messages_notify after insert on public.inquiry_messages
  for each row execute function public.notify_new_inquiry();

create function public.notify_new_report() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.reports
                  where target_type = new.target_type and target_id = new.target_id and id <> new.id) then
    perform public._notify_discord('새 신고가 왔어요. 앱의 마이 > 관리 화면에서 확인해 주세요.');
  end if;
  return null;
end;
$$;
create trigger reports_notify after insert on public.reports
  for each row execute function public.notify_new_report();

revoke execute on function public._notify_discord(text), public.notify_new_inquiry(), public.notify_new_report()
  from public, anon, authenticated;
revoke execute on function public.admin_list_inquiries(), public.admin_get_inquiry(uuid),
  public.admin_close_inquiry(uuid, bigint), public.admin_reply_inquiry(uuid, text, bigint),
  public.admin_set_gift_hidden(uuid, boolean) from public, anon;
grant execute on function public.admin_list_inquiries(), public.admin_get_inquiry(uuid),
  public.admin_close_inquiry(uuid, bigint), public.admin_reply_inquiry(uuid, text, bigint),
  public.admin_set_gift_hidden(uuid, boolean) to authenticated;

commit;
