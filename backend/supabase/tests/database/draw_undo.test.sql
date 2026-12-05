-- BE-14 draw_undo: 추첨을 되돌린 뒤 기록한 시드로 다시 추첨하면 같은 결과가 나온다
-- scripts/draw_undo.sql은 psql 변수(:group_id)와 begin/commit을 쓰므로, 같은 문장을 리터럴 id로 여기서 실행한다.
begin;
select plan(8);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'u' || n || '@test.local' from generate_series(1, 10) n;
insert into public.profiles (id, nickname)
select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'u' || n from generate_series(1, 10) n;

create function pg_temp.u(n int) returns uuid language sql immutable
  as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.g(n int) returns uuid language sql immutable
  as $$ select ('20000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.gift(p_group uuid, p_kind text, p_sender uuid, p_recipient uuid) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.gift_boxes (group_id, recipient_id, kind, box_color, ribbon_color)
  values (p_group, p_recipient, p_kind, 'red', 'gold') returning id into v_id;
  insert into public.gift_box_contents (box_id, sender_id, letter) values (v_id, p_sender, '메리 크리스마스');
  return v_id;
end $$;

-- 그룹 1(멤버 1~5), 그룹 2(멤버 6~10). 각 그룹에 지정 선물 하나와 마니또 셋.
insert into public.groups (id, name, all_manito, created_by) values
  (pg_temp.g(1), '하나', false, pg_temp.u(1)), (pg_temp.g(2), '둘', false, pg_temp.u(6));
insert into public.group_members (group_id, user_id)
select pg_temp.g(1), pg_temp.u(n) from generate_series(1, 5) n
union all select pg_temp.g(2), pg_temp.u(n) from generate_series(6, 10) n;
select pg_temp.gift(pg_temp.g(1), 'designated', pg_temp.u(1), pg_temp.u(2));
select pg_temp.gift(pg_temp.g(1), 'manito', pg_temp.u(n), null) from generate_series(3, 5) n;
select pg_temp.gift(pg_temp.g(2), 'designated', pg_temp.u(6), pg_temp.u(7));
select pg_temp.gift(pg_temp.g(2), 'manito', pg_temp.u(n), null) from generate_series(8, 10) n;

update public.app_config set deadline_at = now() - interval '1 hour';
create temp table first_run as select * from public.run_draw(); -- 시드는 무작위. draws에 기록된다.

create temp table before_undo as select id, group_id, recipient_id from public.gift_boxes;
select set_config('test.seed', (select seed::text from public.draws where group_id = pg_temp.g(1)), true);

-- === scripts/draw_undo.sql 과 같은 문장 (그룹 1) ===
update public.gift_boxes set recipient_id = null
 where id in (select unnest(assigned_box_ids) from public.draws where group_id = pg_temp.g(1));
delete from public.draws where group_id = pg_temp.g(1);
-- =================================================

select is((select count(*)::int from public.gift_boxes where group_id = pg_temp.g(1) and kind = 'manito' and recipient_id is not null),
          0, 'undo clears manito recipients of the group');
select is((select count(*)::int from public.gift_boxes b join before_undo o using (id)
            where b.group_id = pg_temp.g(1) and b.kind = 'designated' and b.recipient_id is distinct from o.recipient_id),
          0, 'undo leaves designated boxes of the group untouched');
select is((select count(*)::int from public.draws where group_id = pg_temp.g(1)), 0, 'undo deletes the draws row');
select is((select count(*)::int from public.gift_boxes b join before_undo o using (id)
            where b.group_id = pg_temp.g(2) and b.recipient_id is distinct from o.recipient_id),
          0, 'undo leaves other groups untouched');
select is((select count(*)::int from public.draws where group_id = pg_temp.g(2)), 1, 'undo keeps other groups draws row');

-- 같은 시드로 다시 추첨하면 그 그룹만 다시 뽑히고 결과가 같다
select is((select count(*)::int from public.run_draw(current_setting('test.seed')::bigint)), 1, 'redraw draws only the undone group');
select is((select count(*)::int from public.gift_boxes b join before_undo o using (id)
            where b.recipient_id is distinct from o.recipient_id),
          0, 'redraw with recorded seed gives identical assignments');
select is((select seed from public.draws where group_id = pg_temp.g(1)), current_setting('test.seed')::bigint, 'redraw records the same seed');

select * from finish();
rollback;
