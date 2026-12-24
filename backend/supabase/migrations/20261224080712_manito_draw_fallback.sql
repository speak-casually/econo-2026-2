-- 일반 그룹 마니또 추첨 폴백: 지정 선물을 안 보낸 멤버를 1순위로 배정하고,
-- 2명 그룹 등 다른 모든 멤버에게 이미 지정 선물을 보낸 경우에만 자기 자신 제외 최소 수령자에게 배정한다.
create or replace function public._draw_group(p_group_id uuid, p_seed bigint)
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
  v_drawn uuid[] := '{}';
  v_boxes uuid[];
  v_senders uuid[];
  v_n int;
begin
  if (select g.all_manito from public.groups g where g.id = p_group_id) then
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

  for v_box in
    select b.id, c.sender_id
      from public.gift_boxes b
      join public.gift_box_contents c on c.box_id = b.id
     where b.group_id = p_group_id and b.kind = 'manito'
     order by md5(p_seed::text || b.id::text), b.id
  loop
    v_recipient := (
      select m.user_id
        from public.group_members m
       where m.group_id = p_group_id
         and m.user_id <> v_box.sender_id
       order by exists (
                  select 1 from public.gift_boxes d
                    join public.gift_box_contents dc on dc.box_id = d.id
                   where d.group_id = p_group_id and d.kind = 'designated'
                     and d.recipient_id = m.user_id and dc.sender_id = v_box.sender_id),
                (select count(*) from public.gift_boxes d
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
