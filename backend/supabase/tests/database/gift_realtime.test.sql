-- BE-18 그룹 광장 실시간 발행
begin;
select plan(2);

select ok(exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gift_boxes'),
          '상자 겉은 실시간으로 발행한다');
select ok(not exists (select 1 from pg_publication_tables
                       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gift_box_contents'),
          '상자 속은 발행하지 않는다');

select * from finish();
rollback;
