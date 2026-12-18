-- 개봉 전 마니또 보낸 사람 비밀

-- 마니또 상자 ---------------------------------------------------------------------------------
-- 모두 마니또 그룹은 참여와 상자 넣기가 한 트랜잭션이다. 멤버가 남의 마니또 상자를 보면
-- 멤버 목록과 맞춰(같은 created_at·xmin, 같은 순서, 같은 때 생김) 누가 넣었는지 알 수 있고,
-- 추첨 뒤 recipient_id가 붙으면 누가 누구의 마니또인지까지 안다.
-- 그래서 마니또 상자는 개봉 시각 전까지 보낸 사람과 받는 사람만 본다. 지정 선물은 보낸 사람이 처음부터 공개다.

-- gift_box_contents 정책이 gift_boxes를 조회하므로, 여기서 contents를 직접 조회하면 정책이 서로를 부른다.
create function public.is_gift_sender(p_box_id uuid) returns boolean
  language sql stable
  security definer
  set search_path = ''
as $$
  select exists (
    select 1 from public.gift_box_contents
     where box_id = p_box_id and sender_id = auth.uid()
  );
$$;
revoke execute on function public.is_gift_sender(uuid) from public, anon;
grant execute on function public.is_gift_sender(uuid) to authenticated;

drop policy "gift_boxes: members read" on public.gift_boxes;
create policy "gift_boxes: members read, manito locked until open" on public.gift_boxes
  for select to authenticated using (
    public.is_group_member(group_id)
    and (kind = 'designated'
         or recipient_id = auth.uid()
         or now() >= (select open_at from public.app_config)
         or public.is_gift_sender(id))
  );

-- 받는 사람은 추첨 뒤 자기 마니또 상자를 본다. created_at은 보낸 사람의 joined_at과 같으므로 읽지 못하게 한다.
-- 열 권한만 있으면 xmin·ctid 같은 시스템 열도 읽을 수 없다. gift_boxes에 열을 더하면 여기에도 더해야 클라이언트가 읽는다.
revoke select on public.gift_boxes from anon, authenticated;
grant select (id, group_id, recipient_id, kind, box_color, ribbon_color, stickers, opened_at)
  on public.gift_boxes to anon, authenticated;
