-- 개봉 전 마니또 보낸 사람 비밀
begin;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-00000000000a', '에이'), ('00000000-0000-0000-0000-00000000000b', '비'),
  ('00000000-0000-0000-0000-00000000000c', '씨');
update public.app_config set service_open_at = now() - interval '1 day';

-- 모두 마니또 그룹: a가 만들고 b, c가 참여한다. 참여와 상자 넣기가 한 트랜잭션이다.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select invite_code from public.create_group('마니또', true, '{"box_color":"red","ribbon_color":"gold","letter":"a"}') \gset
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select public.join_group(:'invite_code', '{"box_color":"blue","ribbon_color":"gold","letter":"b"}') as group_id \gset
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select public.join_group(:'invite_code', '{"box_color":"green","ribbon_color":"gold","letter":"c"}');

-- 추첨 전 (c): 남의 마니또 상자가 보이면 참여 순서·시각과 맞춰 보낸 사람을 알 수 있다
select is((select count(*)::int from public.gift_boxes where group_id = :'group_id'), 1,
          'before draw a member sees only the manito box they sent');
select is((select box_color from public.gift_boxes where group_id = :'group_id'), 'green', 'and it is their own');
select throws_ok($$ select created_at from public.gift_boxes $$, '42501', null, 'box created_at is not readable');
select throws_ok($$ select xmin from public.gift_boxes $$, '42501', null, 'box xmin is not readable');
select throws_ok($$ select ctid from public.gift_boxes $$, '42501', null, 'box ctid is not readable');

-- 지정 선물은 보낸 사람이 처음부터 공개라서 멤버 모두가 겉을 본다
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select public.place_gift(:'group_id', 'designated', '00000000-0000-0000-0000-00000000000b',
                         '{"box_color":"white","ribbon_color":"red","letter":"to b"}');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_boxes where group_id = :'group_id' and kind = 'designated'), 1,
          'a bystander member still sees a designated box');

-- 추첨 후, 개봉 전
reset role;
update public.app_config set deadline_at = now() - interval '1 hour';
select public.run_draw();
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_boxes where group_id = :'group_id' and kind = 'manito'), 2,
          'after draw a member sees the manito box they sent and the one they receive');
select is((select count(*)::int from public.gift_boxes
            where group_id = :'group_id' and kind = 'manito' and recipient_id = auth.uid()), 1,
          'the recipient sees their manito box');
select is((select count(*)::int from public.gift_boxes
            where group_id = :'group_id' and kind = 'manito'
              and recipient_id is distinct from auth.uid() and not public.is_gift_sender(id)), 0,
          'nobody else''s manito box is visible before open');
select is((select count(*)::int from public.gift_box_contents where sender_id <> auth.uid()), 0,
          'contents stay locked before open');

-- 개봉 후: 멤버 모두가 겉을 본다
reset role;
update public.app_config set open_at = now() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.gift_boxes where group_id = :'group_id' and kind = 'manito'), 3,
          'after open members see every manito box');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.gift_boxes), 0, 'anon still sees no boxes');

select * from finish();
rollback;
