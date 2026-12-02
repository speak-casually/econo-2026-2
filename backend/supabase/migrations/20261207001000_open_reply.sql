-- BE-11 개봉과 고마워요 답장, 선물 신고

-- 개봉 ---------------------------------------------------------------------------------
-- 받는 사람이 상자 하나를 연다. 처음 연 시각만 남기고(개봉률 지표), 속과 보낸 사람을 돌려준다.
-- 마니또의 보낸 사람은 여기서 처음 공개된다. gift_boxes에는 보낸 사람 열이 없으므로 definer로 속을 읽는다.
create function public.open_gift(p_box_id uuid) returns jsonb
  language plpgsql
  security definer
  set search_path = ''
as $$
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
  if now() < (select open_at from public.app_config) then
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
             'youtube_id', c.youtube_id)
      from public.gift_box_contents c
      join public.profiles p on p.id = c.sender_id
     where c.box_id = v_box.id);
end;
$$;
revoke execute on function public.open_gift(uuid) from public, anon;
grant execute on function public.open_gift(uuid) to authenticated;

-- 고마워요 답장 (P2) ------------------------------------------------------------------------
-- 받은 사람이 개봉 시각부터 반응 마감 전까지 상자마다 한 번 쓴다. 고치거나 지울 수 없다.
create table public.gift_replies (
  box_id     uuid primary key references public.gift_boxes (id) on delete cascade,
  message    text not null check (char_length(message) between 1 and 50 and message ~ '[^[:space:]　]'),
  created_at timestamptz not null default now()
);

alter table public.gift_replies enable row level security;
revoke all on public.gift_replies from anon, authenticated;
grant select on public.gift_replies to anon, authenticated;
grant insert (box_id, message) on public.gift_replies to authenticated;

create policy "gift_replies: recipient writes between open and react deadline" on public.gift_replies
  for insert to authenticated
  with check (
    exists (select 1 from public.gift_boxes b where b.id = box_id and b.recipient_id = auth.uid())
    and now() >= (select open_at from public.app_config)
    and now() < (select react_deadline_at from public.app_config)
  );

-- 받은 사람은 상자로, 보낸 사람은 속(본인 것은 언제나 읽힌다)으로 찾는다.
create policy "gift_replies: recipient or sender reads" on public.gift_replies
  for select to authenticated
  using (
    exists (select 1 from public.gift_boxes b where b.id = box_id and b.recipient_id = auth.uid())
    or exists (select 1 from public.gift_box_contents c where c.box_id = gift_replies.box_id and c.sender_id = auth.uid())
  );

-- 선물 신고 (P1) -----------------------------------------------------------------------------
-- 받은 사람만 개봉 시각 뒤에 자기 상자를 신고한다. 숨김은 BE-13에서 정한다.
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('card', 'profile', 'gift'));

create or replace function public.check_report_target() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if (new.target_type = 'card' and not exists (select 1 from public.tree_cards where id = new.target_id))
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
