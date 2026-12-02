-- 한 그룹의 추첨을 되돌린다 (BE-14). 되돌린 뒤 run_draw(<기록한 시드>)를 다시 부르면 같은 결과가 나온다.
-- 사용(psql): psql "<connection string>" -v group_id="'<그룹 uuid>'" -f draw_undo.sql
-- SQL 편집기에서는 아래 :group_id를 '<그룹 uuid>'로 바꿔 붙여 넣는다.
-- 시드는 지우기 전에 확인해 적어 둔다: select seed from public.draws where group_id = :group_id;
-- 한 번에 한 그룹만 되돌리고 바로 다시 추첨한다. run_draw(시드)는 draws 행이 없는 모든 그룹에 같은 시드를 쓰므로,
-- 두 그룹을 되돌린 채 한 시드로 추첨하면 다른 그룹의 결과가 바뀐다.
begin;

select set_config('draw_undo.group_id', :group_id, true);

do $$
declare
  v_group uuid := current_setting('draw_undo.group_id')::uuid;
begin
  if not exists (select 1 from public.draws where group_id = v_group) then
    raise exception 'draw_not_found';
  end if;
  if exists (select 1 from public.groups g
              where g.id <> v_group and not exists (select 1 from public.draws d where d.group_id = g.id)) then
    raise exception 'other_group_undrawn';  -- 다른 그룹이 추첨 전 상태다. 그 그룹부터 다시 추첨한다
  end if;
  if exists (select 1 from public.gift_boxes b join public.draws d on b.id = any (d.assigned_box_ids)
              where d.group_id = v_group and b.opened_at is not null) then
    raise exception 'already_opened';  -- 이미 연 상자의 받는 사람은 바꾸지 않는다
  end if;
end;
$$;

update public.gift_boxes
   set recipient_id = null
 where id in (select unnest(assigned_box_ids) from public.draws where group_id = :group_id);

delete from public.draws where group_id = :group_id;

commit;
