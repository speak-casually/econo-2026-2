-- BE-10 마니또 추첨: 자기 자신은 제외, 지정 선물 안 보낸 멤버 우선(없으면 폴백), 받은 수가 적은 멤버부터 준다
begin;
select plan(26);

-- 사용자 1~100. 일반 그룹 예시는 1~5(민지·서준·하은·지호·유나), 4명 그룹은 6~9(A·B·C·D), 2명 그룹은 10~11, 분산 그룹은 12~15, 혼자 그룹은 16, 3명 폴백 그룹은 17~19. 30은 그룹 1의 외부인.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'u' || n || '@test.local'
  from generate_series(1, 100) n;
insert into public.profiles (id, nickname)
select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'u' || n
  from generate_series(1, 100) n;

create function pg_temp.u(n int) returns uuid language sql immutable
  as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.g(n int) returns uuid language sql immutable
  as $$ select ('20000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

-- 선물 하나(겉 + 속). 쓰기 RPC의 마감·횟수 검사를 피하려고 postgres로 직접 넣는다.
create function pg_temp.gift(p_group uuid, p_kind text, p_sender uuid, p_recipient uuid) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.gift_boxes (group_id, round_id, recipient_id, kind, box_color, ribbon_color)
  values (p_group, p_group, p_recipient, p_kind, 'red', 'gold') returning id into v_id;
  insert into public.gift_box_contents (box_id, sender_id, letter) values (v_id, p_sender, '메리 크리스마스');
  return v_id;
end $$;

-- 그룹: 1 예시, 2 받은 수 최소, 3 2명 폴백, 4 분산, 5 일반 1명 미전달, 6 3명 폴백 최소 수령, 11·12·13·200 모두 마니또 1·2·3·100명
insert into public.groups (id, name, all_manito, created_by) values
  (pg_temp.g(1), '예시', false, pg_temp.u(1)),
  (pg_temp.g(2), '넷', false, pg_temp.u(6)),
  (pg_temp.g(3), '둘', false, pg_temp.u(10)),
  (pg_temp.g(4), '분산', false, pg_temp.u(12)),
  (pg_temp.g(5), '혼자', false, pg_temp.u(16)),
  (pg_temp.g(6), '셋폴백', false, pg_temp.u(17)),
  (pg_temp.g(11), '모두 1', true, pg_temp.u(1)),
  (pg_temp.g(12), '모두 2', true, pg_temp.u(1)),
  (pg_temp.g(13), '모두 3', true, pg_temp.u(1)),
  (pg_temp.g(200), '모두 100', true, pg_temp.u(1));
insert into public.group_members (group_id, user_id)
select pg_temp.g(1), pg_temp.u(n) from generate_series(1, 5) n
union all select pg_temp.g(2), pg_temp.u(n) from generate_series(6, 9) n
union all select pg_temp.g(3), pg_temp.u(n) from generate_series(10, 11) n
union all select pg_temp.g(4), pg_temp.u(n) from generate_series(12, 15) n
union all select pg_temp.g(5), pg_temp.u(16)
union all select pg_temp.g(6), pg_temp.u(n) from generate_series(17, 19) n
union all select pg_temp.g(s), pg_temp.u(n) from (values (11, 1), (12, 2), (13, 3), (200, 100)) v(s, size), generate_series(1, size) n;

-- 회차 id를 그룹 id와 같게 둔다
insert into public.gift_rounds (id, group_id, open_at) select id, id, now() + interval '1 hour' from public.groups where id::text like '20000000-%';
-- 개봉한 뒤 들어온 멤버는 받지 않으므로, 모두 전부터 있던 것으로 둔다
update public.group_members set joined_at = now() - interval '1 day';

-- 아직 추첨하지 않은 회차를 모두 추첨하고, 추첨한 회차를 돌려준다
create function pg_temp.run_draw() returns table (group_id uuid) language plpgsql as $$
begin
  for group_id in select r.id from public.gift_rounds r where r.id::text like '20000000-%' and not exists (select 1 from public.draws d where d.round_id = r.id) loop
    perform public._draw_round(group_id);
    return next;
  end loop;
end $$;

-- 예시: 지정 서준→민지, 민지→유나, 지호→민지. 마니또는 서준·민지·지호.
select pg_temp.gift(pg_temp.g(1), 'designated', pg_temp.u(2), pg_temp.u(1));
select pg_temp.gift(pg_temp.g(1), 'designated', pg_temp.u(1), pg_temp.u(5));
select pg_temp.gift(pg_temp.g(1), 'designated', pg_temp.u(4), pg_temp.u(1));
select pg_temp.gift(pg_temp.g(1), 'manito', pg_temp.u(n), null) from (values (2), (1), (4)) v(n);
-- 받은 수 최소: 지정 A→B, C→B, D→B. A가 마니또.
select pg_temp.gift(pg_temp.g(2), 'designated', pg_temp.u(n), pg_temp.u(7)) from (values (6), (8), (9)) v(n);
select set_config('test.box_a', pg_temp.gift(pg_temp.g(2), 'manito', pg_temp.u(6), null)::text, true);
-- 2명 일반 그룹 폴백: 서로 지정 선물 + 서로 마니또.
select pg_temp.gift(pg_temp.g(3), 'designated', pg_temp.u(10), pg_temp.u(11));
select pg_temp.gift(pg_temp.g(3), 'designated', pg_temp.u(11), pg_temp.u(10));
select set_config('test.box_pair_10', pg_temp.gift(pg_temp.g(3), 'manito', pg_temp.u(10), null)::text, true);
select set_config('test.box_pair_11', pg_temp.gift(pg_temp.g(3), 'manito', pg_temp.u(11), null)::text, true);
-- 분산: 지정 선물 없이 12·13·14가 마니또.
select pg_temp.gift(pg_temp.g(4), 'manito', pg_temp.u(n), null) from generate_series(12, 14) n;
-- 일반 1명 그룹: 16 혼자 마니또 -> 미전달.
select set_config('test.box_solo', pg_temp.gift(pg_temp.g(5), 'manito', pg_temp.u(16), null)::text, true);
-- 3명 일반 그룹 폴백: 17이 18·19 모두에게 지정 선물, 19도 18에게 지정 선물(18은 2개, 19는 1개). 17의 마니또는 19로 폴백.
select pg_temp.gift(pg_temp.g(6), 'designated', pg_temp.u(17), pg_temp.u(18));
select pg_temp.gift(pg_temp.g(6), 'designated', pg_temp.u(17), pg_temp.u(19));
select pg_temp.gift(pg_temp.g(6), 'designated', pg_temp.u(19), pg_temp.u(18));
select pg_temp.gift(pg_temp.g(6), 'manito', pg_temp.u(17), null);
-- 모두 마니또: 멤버마다 마니또 상자 하나
select pg_temp.gift(m.group_id, 'manito', m.user_id, null)
  from public.group_members m where m.group_id in (pg_temp.g(11), pg_temp.g(12), pg_temp.g(13), pg_temp.g(200));

-- 개봉 전 -----------------------------------------------------------------------------
select throws_ok($$ select * from pg_temp.run_draw() $$, 'P0001', 'not_opened_yet', 'draw before the open date rejected');
select is((select count(*)::int from public.draws), 0, 'nothing recorded before the open date');
update public.gift_rounds set open_at = now() - interval '1 hour';

-- 계산만 (_draw_assign) -------------------------------------------------------------------
select is((select count(*)::int
             from generate_series(1, 20) s
             cross join lateral public._draw_assign(pg_temp.g(1), s) r
             join public.gift_box_contents c on c.box_id = r.box_id
            where r.recipient_id = c.sender_id
               or exists (select 1 from public.gift_boxes d join public.gift_box_contents dc on dc.box_id = d.id
                           where d.group_id = pg_temp.g(1) and d.kind = 'designated'
                             and dc.sender_id = c.sender_id and d.recipient_id = r.recipient_id)),
          0, 'example group seeds 1-20: manito never goes to self or designated recipient');
select is((select count(*)::int from generate_series(1, 20) s cross join lateral public._draw_assign(pg_temp.g(1), s) r),
          60, 'example group seeds 1-20: every manito box has a row');

select is((select count(*)::int
             from generate_series(1, 20) s
             cross join lateral public._draw_assign(pg_temp.g(2), s) r
            where r.recipient_id is distinct from pg_temp.u(8) and r.recipient_id is distinct from pg_temp.u(9)),
          0, 'fewest-received rule: A manito goes to C or D for seeds 1-20');

-- 앞에서 배정한 마니또도 받은 수에 들어간다: 3개를 4명에게 나누면 아무도 2개를 받지 않는다
select is((select max(cnt)::int from (select s, r.recipient_id, count(*) cnt
             from generate_series(1, 20) s cross join lateral public._draw_assign(pg_temp.g(4), s) r
            group by s, r.recipient_id) t),
          1, 'earlier manito assignments count: nobody gets two of three boxes');

select results_eq($$ select * from public._draw_assign(pg_temp.g(1), 7) order by box_id $$,
                  $$ select * from public._draw_assign(pg_temp.g(1), 7) order by box_id $$,
                  'same group and seed gives same result');
select isnt((select array_agg(recipient_id order by box_id) from public._draw_assign(pg_temp.g(200), 1)),
            (select array_agg(recipient_id order by box_id) from public._draw_assign(pg_temp.g(200), 2)),
            'different seed gives different 100-member cycle');

-- 3명 폴백에서도 받은 수가 적은 멤버에게 간다(18은 2개, 19는 1개 -> 시드 1~20 모두 19)
select is((select count(*)::int
             from generate_series(1, 20) s
             cross join lateral public._draw_assign(pg_temp.g(6), s) r
            where r.recipient_id is distinct from pg_temp.u(19)),
          0, 'fallback prefers fewest-received member for seeds 1-20');

-- 권한 -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', pg_temp.u(1)), true);
select throws_ok($$ select public._draw_round(pg_temp.g(1)) $$, '42501', null, 'logged-in user cannot call _draw_round');
select throws_ok($$ select * from public._draw_assign(pg_temp.g(1), 1) $$, '42501', null, 'logged-in user cannot call _draw_assign');
reset role;

-- 실행 (_draw_round) ---------------------------------------------------------------------
create temp table first_run as select * from pg_temp.run_draw();
select is((select count(*)::int from first_run where group_id in
             (pg_temp.g(1), pg_temp.g(2), pg_temp.g(3), pg_temp.g(4), pg_temp.g(5), pg_temp.g(6), pg_temp.g(11), pg_temp.g(12), pg_temp.g(13), pg_temp.g(200))),
          10, 'first run draws every test group');
create temp table after_first as select id, recipient_id from public.gift_boxes;

select is((select count(*)::int from pg_temp.run_draw()), 0, 'second run draws no group');
select is((select count(*)::int from public.gift_boxes b join after_first a using (id)
            where b.recipient_id is distinct from a.recipient_id), 0, 'second run changes no assignment');

-- 기록한 시드로 다시 계산하면 실제 배정과 같다
select is((select count(*)::int
             from public.draws d
             cross join lateral public._draw_assign(d.group_id, d.seed) r
             join public.gift_boxes b on b.id = r.box_id
            where d.group_id = pg_temp.g(1) and b.recipient_id is distinct from r.recipient_id),
          0, 'recorded seed reproduces the assignment');

-- 2명 일반 그룹: 서로 지정 선물을 보냈어도 마니또가 상대에게 폴백 배정된다
select is((select (undelivered_box_ids, cardinality(assigned_box_ids)) from public.draws where group_id = pg_temp.g(3)),
          ('{}'::uuid[], 2),
          'two-member normal group with mutual designated gifts: both manito boxes assigned via fallback');
select is((select array_agg(recipient_id order by id) from public.gift_boxes
            where id in (current_setting('test.box_pair_10')::uuid, current_setting('test.box_pair_11')::uuid)),
          (select array_agg(expected order by box_id) from (values
             (current_setting('test.box_pair_10')::uuid, pg_temp.u(11)),
             (current_setting('test.box_pair_11')::uuid, pg_temp.u(10))) v(box_id, expected)),
          'two-member normal group fallback delivers each manito to the other member');

-- 일반 1명 그룹: 자기 자신만 있으므로 미전달
select is((select (undelivered_box_ids, assigned_box_ids) from public.draws where group_id = pg_temp.g(5)),
          (array[current_setting('test.box_solo')::uuid], '{}'::uuid[]),
          'solo normal group: manito box recorded as undelivered');

-- 모두 마니또 1명은 미전달, 2·3·100명은 하나의 순환으로 정확히 1개씩 주고받는다
select is((select (undelivered_box_ids, assigned_box_ids) from public.draws where group_id = pg_temp.g(11)),
          ((select array_agg(id) from public.gift_boxes where group_id = pg_temp.g(11)), '{}'::uuid[]),
          'all-manito with one member: undelivered');
select is((select array_agg(ok order by s)
             from (select s, bool_and(b.recipient_id is not null and b.recipient_id <> c.sender_id)
                             and count(distinct b.recipient_id) = s and count(*) = s as ok
                     from (values (12, 2), (13, 3), (200, 100)) v(gn, s)
                     join public.gift_boxes b on b.group_id = pg_temp.g(gn)
                     join public.gift_box_contents c on c.box_id = b.id
                    group by s) t),
          array[true, true, true], 'all-manito 2, 3, 100: each gives one, receives one, never self');

-- 하나의 순환: 한 사람에서 받는 사람을 따라가면 정확히 n번째에 처음으로 돌아온다
select is((select array_agg(back_at order by s)
             from (values (13, 3), (200, 100)) v(gn, s)
             cross join lateral (
               with recursive edge as (
                 select c.sender_id, b.recipient_id from public.gift_boxes b
                   join public.gift_box_contents c on c.box_id = b.id
                  where b.group_id = pg_temp.g(v.gn)),
               walk(start_id, at_id, step) as (
                 select e.sender_id, e.recipient_id, 1
                   from edge e where e.sender_id = (select min(sender_id::text)::uuid from edge)
                 union all
                 select w.start_id, e.recipient_id, w.step + 1
                   from walk w join edge e on e.sender_id = w.at_id
                  where w.at_id <> w.start_id and w.step < 100)
               select min(step) as back_at from walk where at_id = start_id) t),
          array[3, 100], 'all-manito 3, 100: assignments form a single cycle');

-- 읽기 -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', pg_temp.u(5)), true);
select is((select count(*)::int from public.draws where group_id = pg_temp.g(1)), 1, 'member reads draw');
select throws_ok($$select seed from public.draws$$, '42501', null, 'member cannot read seed');
select throws_ok($$select assigned_box_ids from public.draws$$, '42501', null, 'member cannot read assigned_box_ids');
select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', pg_temp.u(30)), true);
select is((select count(*)::int from public.draws where group_id = pg_temp.g(1)), 0, 'outsider reads no draw');
set local role anon;
select is((select count(*)::int from public.draws), 0, 'anon reads no draw');
reset role;

select * from finish();
rollback;
