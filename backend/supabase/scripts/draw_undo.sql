-- 한 그룹의 추첨을 되돌린다 (BE-14). 되돌린 뒤 run_draw(<기록한 시드>)를 다시 부르면 같은 결과가 나온다.
-- 사용(psql): psql "$DB_URL" -v group_id="'<그룹 uuid>'" -f draw_undo.sql
-- SQL 편집기에서는 아래 :group_id를 '<그룹 uuid>'로 바꿔 붙여 넣는다.
-- 시드는 지우기 전에 확인해 적어 둔다: select seed from public.draws where group_id = :group_id;
begin;

update public.gift_boxes
   set recipient_id = null
 where id in (select unnest(assigned_box_ids) from public.draws where group_id = :group_id);

delete from public.draws where group_id = :group_id;

commit;
