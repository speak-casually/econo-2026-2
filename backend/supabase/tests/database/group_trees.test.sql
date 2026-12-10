-- BE-18 그룹 트리 꾸미기 저장
begin;
select plan(19);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'), ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨');
insert into public.groups (id, name, created_by) values
  ('20000000-0000-0000-0000-000000000001', '그룹', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000002', '다른 그룹', '00000000-0000-0000-0000-00000000000c');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000c');

select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'group_trees'),
          'group_trees is published');
-- DELETE 이벤트는 기본키만 싣고 RLS 없이 필터 없는 구독자 모두에게 간다: 기본키에 그룹·사람이 들어 있으면 멤버십이 샌다.
select col_is_pk('public', 'group_trees', 'id', 'primary key is a bare id, so DELETE events carry no membership');
select table_privs_are('public', 'group_trees', 'authenticated', array['SELECT'], 'authenticated may only select');
select table_privs_are('public', 'group_trees', 'anon', array['SELECT'], 'anon may only select');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok($$select public.save_group_tree('20000000-0000-0000-0000-000000000001',
  '{"star":"gold","ornaments":[{"id":"o1","x":0.2,"y":0.8}]}')$$, 'member saves');
select is((select count(*)::int from public.group_trees), 1, 'saver reads own row');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.group_trees), 1, 'other member reads');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.group_trees), 0, 'other group sees nothing');
select throws_ok($$select public.save_group_tree('20000000-0000-0000-0000-000000000001', '{}')$$,
  'P0001', 'not_member', 'non-member cannot save');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$insert into public.group_trees (group_id, user_id) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'direct insert denied');
select throws_ok($$truncate public.group_trees$$, '42501', null, 'truncate denied');
select throws_ok($$update public.group_trees set star = 'x'$$, '42501', null, 'direct update denied');
select is((select star from public.group_trees where user_id = '00000000-0000-0000-0000-00000000000a'), 'gold', 'direct update changed nothing');

-- invalid_tree 표 구동
create temp table bad (tree jsonb);
grant all on bad to authenticated;
insert into bad values
  ('[]'), ('{"star":1}'), ('{"ornaments":{}}'),
  ((select jsonb_build_object('ornaments', jsonb_agg('{"id":"a","x":0.5,"y":0.5}'::jsonb)) from generate_series(1, 31))),
  ('{"ornaments":[{"id":"","x":0.5,"y":0.5}]}'),
  ('{"ornaments":[{"id":"a","x":1.2,"y":0.5}]}'),
  ('{"ornaments":[{"id":"a","x":0.5}]}'),
  ('{"ornaments":[{"id":"a","x":0.5,"y":0.5,"z":1}]}'),
  (jsonb_build_object('star', repeat('s', 41))),
  (jsonb_build_object('ornaments', jsonb_build_array(jsonb_build_object('id', repeat('i', 41), 'x', 0.5, 'y', 0.5)))),
  ('{"star":""}'), ('{"star":"   "}'), ('{"star":"gold","extra":1}'), ('{"star":"Gold!"}'),
  ('{"ornaments":[{"id":"a b","x":0.5,"y":0.5}]}');
create temp table bad_result (n int);
grant all on bad_result to authenticated;
do $$
declare r record;
begin
  for r in select tree from bad loop
    begin
      perform public.save_group_tree('20000000-0000-0000-0000-000000000001', r.tree);
    exception when others then
      if sqlerrm = 'invalid_tree' then insert into bad_result values (1); end if;
    end;
  end loop;
end $$;
select is((select count(*)::int from bad_result), 15, 'all bad trees raise invalid_tree');

select public.save_group_tree('20000000-0000-0000-0000-000000000001', '{"star":null,"ornaments":[]}');
select is((select (star is null)::text || count(*) from public.group_trees where user_id = '00000000-0000-0000-0000-00000000000a' group by star), 'true1', 'second save keeps one row, last value');

-- 트리 저장 횟수는 선물 저장(place_gift·update_gift)과 따로 센다. 위에서 2번 저장했다.
do $$ begin
  for i in 1..8 loop
    perform public.save_group_tree('20000000-0000-0000-0000-000000000001', '{"star":"star-gold"}');
  end loop;
end $$;
select throws_ok($$select public.save_group_tree('20000000-0000-0000-0000-000000000001', '{}')$$,
  'P0001', 'rate_limited', '11th tree save in a minute is limited');
select lives_ok($$select public.place_gift('20000000-0000-0000-0000-000000000001', 'designated', '00000000-0000-0000-0000-00000000000b',
  '{"box_color":"red","ribbon_color":"none","letter":"트리와 따로"}')$$, 'tree saves do not use up the gift save limit');

reset role;
delete from public.group_members
 where group_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.group_trees where user_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'leaving the group deletes the tree');
insert into public.group_members (group_id, user_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a');
update public.app_config set open_at = now() - interval '1 second';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$select public.save_group_tree('20000000-0000-0000-0000-000000000001', '{}')$$,
  'P0001', 'tree_locked', 'locked after open_at');

select * from finish();
rollback;
