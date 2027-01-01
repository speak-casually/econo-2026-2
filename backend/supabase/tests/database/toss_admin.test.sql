-- 토스 운영: 문의 답장, 선물 숨김, Discord 알림
begin;
select plan(36);

insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid, x || '@t.test' from unnest(array['a1','b1','c1']) x;
insert into public.profiles (id, nickname) values
  ('00000000-0000-0000-0000-0000000000a1', '운영'), ('00000000-0000-0000-0000-0000000000b1', '하나'), ('00000000-0000-0000-0000-0000000000c1', '둘');
create function pg_temp.me(x text, r text default null) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || x, 'role', 'authenticated',
    'app_metadata', json_build_object('role', r))::text, true) $$;
create function pg_temp.queued() returns int language sql security definer as $$ select count(*)::int from net.http_request_queue where url = 'https://discord.test/hook' $$;
create function pg_temp.last_id() returns bigint language sql security definer as $$ select max(id) from public.inquiry_messages $$;

-- 주소가 없으면 알림 없이 저장된다
delete from vault.secrets where name = 'discord_webhook_url';
set local role authenticated;
select pg_temp.me('c1');
select lives_ok($$ select public.send_inquiry('주소 없을 때') $$, 'inquiry is saved without a webhook');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values ('profile', '00000000-0000-0000-0000-0000000000a1', 'spam') $$, 'report is saved without a webhook');
select is(pg_temp.queued(), 0, 'nothing is queued');
reset role;
select vault.create_secret('https://discord.test/hook', 'discord_webhook_url');

-- 알림
set local role authenticated;
select pg_temp.me('b1');
select lives_ok($$ select public.send_inquiry('비밀 내용 하나') $$, 'user sends');
select is(pg_temp.queued(), 1, 'first message notifies');
select lives_ok($$ select public.send_inquiry('이어서') $$, 'user sends again');
select is(pg_temp.queued(), 1, 'a follow-up does not');
insert into public.reports (target_type, target_id, reason) values ('profile', '00000000-0000-0000-0000-0000000000c1', 'abuse');
select is(pg_temp.queued(), 2, 'first report of a target notifies');
select pg_temp.me('a1');
insert into public.reports (target_type, target_id, reason) values ('profile', '00000000-0000-0000-0000-0000000000c1', 'spam');
select is(pg_temp.queued(), 2, 'a second report of it does not');
reset role;
select is((select count(*)::int from net.http_request_queue where url = 'https://discord.test/hook'
            and convert_from(body, 'utf8') ~ '비밀|하나|둘|0000'), 0, 'no content, nickname or id leaves');

-- 관리자가 아니면 막힌다
set local role authenticated;
select pg_temp.me('b1');
select throws_ok($$ select * from public.admin_list_inquiries() $$, 'P0001', 'forbidden', 'user: list');
select throws_ok($$ select * from public.admin_get_inquiry('00000000-0000-0000-0000-0000000000c1') $$, 'P0001', 'forbidden', 'user: read');
select throws_ok($$ select public.admin_reply_inquiry('00000000-0000-0000-0000-0000000000b1', '가짜', 1) $$, 'P0001', 'forbidden', 'user: reply');
select throws_ok($$ select public.admin_close_inquiry('00000000-0000-0000-0000-0000000000b1', 1) $$, 'P0001', 'forbidden', 'user: close');
select throws_ok($$ select public.admin_set_gift_hidden('00000000-0000-0000-0000-0000000000b1', true) $$, 'P0001', 'forbidden', 'user: hide gift');
select throws_ok($$ select public._notify_discord('x') $$, '42501', null, 'user cannot post to Discord');
set local role anon;
select throws_ok($$ select * from public.admin_list_inquiries() $$, '42501', null, 'anon: list');

-- 답장
set local role authenticated;
select pg_temp.me('a1', 'admin');
select is((select count(*)::int from public.admin_list_inquiries() where waiting), 2, 'both threads wait');
select is((select last_body from public.admin_list_inquiries() where nickname = '하나'), '이어서', 'the last message is the preview');
select is((select array_agg(body) from public.admin_get_inquiry('00000000-0000-0000-0000-0000000000b1')), array['비밀 내용 하나', '이어서'], 'thread, oldest first');
select throws_ok($$ select public.admin_reply_inquiry('00000000-0000-0000-0000-0000000000b1', E' \n　', 1) $$, 'P0001', 'invalid_body', 'blank reply');
select throws_ok($$ select public.admin_reply_inquiry('00000000-0000-0000-0000-0000000000ff', '안녕', 1) $$, 'P0001', 'target_not_found', 'unknown user');
select lives_ok($$ select public.admin_reply_inquiry('00000000-0000-0000-0000-0000000000b1', ' 확인했어요 ', pg_temp.last_id() - 1) $$, 'reply having seen all but the last message');
select is((select waiting from public.admin_list_inquiries() where nickname = '하나'), true, 'the unseen message still waits');
select lives_ok($$ select public.admin_close_inquiry('00000000-0000-0000-0000-0000000000b1', pg_temp.last_id()) $$, 'close');
select is((select waiting from public.admin_list_inquiries() where nickname = '하나'), false, 'nothing waits');
select is(pg_temp.queued(), 2, 'a reply does not notify');
select pg_temp.me('b1');
select is((select body from public.inquiry_messages where sender = 'admin'), '확인했어요', 'the user reads the reply');
select public.send_inquiry('또 있어요');
select is(pg_temp.queued(), 3, 'a new question after that notifies');
reset role;

-- 선물 숨김: b1이 c1에게 보낸, 열린 선물
insert into public.groups (id, name, invite_code, created_by) values ('20000000-0000-0000-0000-0000000000a1', '운영 시험', 'admintst', '00000000-0000-0000-0000-0000000000b1');
insert into public.group_members (group_id, user_id) select '20000000-0000-0000-0000-0000000000a1', ('00000000-0000-0000-0000-0000000000' || x)::uuid from unnest(array['b1','c1']) x;
insert into public.gift_rounds (id, group_id, open_at) values ('40000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1', now() - interval '1 hour');
insert into public.gift_boxes (id, group_id, round_id, recipient_id, kind, box_color, ribbon_color) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'designated', 'red', 'gold');
insert into public.gift_box_contents (box_id, sender_id, letter) values ('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '나쁜 말');

set local role authenticated;
select pg_temp.me('c1');
insert into public.reports (target_type, target_id, reason) values ('gift', '30000000-0000-0000-0000-0000000000a1', 'abuse');
select pg_temp.me('a1', 'admin');
select lives_ok($$ select public.admin_set_gift_hidden('30000000-0000-0000-0000-0000000000a1', true) $$, 'admin hides a gift');
select is((select hidden from public.admin_list_reports() where target_type = 'gift'), true, 'the list says so');
select pg_temp.me('c1');
select is(public.open_gift('30000000-0000-0000-0000-0000000000a1') ->> 'letter', '운영진이 숨긴 선물이에요', 'the recipient gets a notice');
select is((select count(*)::int from public.gift_box_contents), 0, 'and cannot read the row');
select pg_temp.me('b1');
select is((select letter from public.gift_box_contents), '나쁜 말', 'the sender still reads it');
select pg_temp.me('a1', 'admin');
select public.admin_set_gift_hidden('30000000-0000-0000-0000-0000000000a1', false);
select pg_temp.me('c1');
select is(public.open_gift('30000000-0000-0000-0000-0000000000a1') ->> 'letter', '나쁜 말', 'undone');
select pg_temp.me('a1', 'admin');
select throws_ok($$ select public.admin_set_gift_hidden('30000000-0000-0000-0000-0000000000ff', true) $$, 'P0001', 'target_not_found', 'unknown gift');

select * from finish();
rollback;
