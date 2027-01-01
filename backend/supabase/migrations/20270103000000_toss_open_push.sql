-- 토스 버전: 회차가 열리면 알림을 켠 멤버에게 토스 푸시를 한 번 보낸다
-- (docs/superpowers/specs/2027-01-01-toss-open-push-design.md)
begin;

-- 알림을 켠 사람. anon_key는 발송할 때 쓰는 토스 사용자 식별키라 클라이언트에 보이지 않는다.
-- 쓰기는 toss-push-subscribe(service_role)만 한다. 끄는 것은 자기 줄을 지우는 것이다.
create table public.toss_push_subscriptions (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  anon_key  text not null,
  agreed_at timestamptz not null default now()
);
alter table public.toss_push_subscriptions enable row level security;
revoke all on public.toss_push_subscriptions from anon, authenticated;
grant select (user_id, agreed_at), delete on public.toss_push_subscriptions to authenticated;
grant select, insert, update, delete on public.toss_push_subscriptions to service_role;
create policy "toss_push_subscriptions: read own" on public.toss_push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "toss_push_subscriptions: delete own" on public.toss_push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- 회차와 사람마다 한 줄. 정책이 없어 클라이언트는 읽지도 쓰지도 못한다.
create table public.toss_push_logs (
  round_id   uuid not null references public.gift_rounds (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  error      text,
  message_id text,
  updated_at timestamptz not null default now(),
  primary key (round_id, user_id)
);
create index toss_push_logs_user_id_idx on public.toss_push_logs (user_id);
alter table public.toss_push_logs enable row level security;
revoke all on public.toss_push_logs from anon, authenticated;
grant select, insert, update, delete on public.toss_push_logs to service_role;

create index gift_rounds_open_at_idx on public.gift_rounds (open_at);

-- 지금 보내야 하는 것. 1시간이 지난 개봉은 늦은 알림이라 보내지 않는다.
-- 개봉 뒤에 알림을 켜거나 그룹에 들어온 사람은 이미 열린 것을 보고 있으므로 뺀다.
create function public._due_open_pushes()
  returns table (round_id uuid, group_id uuid, user_id uuid, anon_key text)
  language sql stable
  set search_path = ''
as $$
  select r.id, r.group_id, s.user_id, s.anon_key
    from public.gift_rounds r
    join public.group_members m on m.group_id = r.group_id and m.joined_at < r.open_at
    join public.toss_push_subscriptions s on s.user_id = m.user_id and s.agreed_at < r.open_at
   where r.open_at <= now() and r.open_at > now() - interval '1 hour'
     and exists (select 1 from public.gift_boxes b where b.round_id = r.id)
     and not exists (select 1 from public.toss_push_logs l where l.round_id = r.id and l.user_id = s.user_id);
$$;
revoke execute on function public._due_open_pushes() from public, anon, authenticated;
grant execute on function public._due_open_pushes() to postgres, service_role;

-- 보내기 전에 sending으로 기록하고 돌려준다. 토스에 중복 방지가 없어 한 번만 보내는 것을 여기서 지킨다.
-- 겹쳐 실행되면 뒤 실행의 insert가 앞 실행을 기다린 뒤 아무것도 넣지 않는다. 기록이 있으면 결과와 상관없이 다시 보내지 않는다.
create function public.claim_open_pushes(p_limit int)
  returns table (round_id uuid, group_id uuid, user_id uuid, anon_key text)
  language sql
  set search_path = ''
as $$
  with due as (
    select * from public._due_open_pushes() d order by d.round_id, d.user_id limit p_limit
  ), claimed as (
    insert into public.toss_push_logs as l (round_id, user_id)
    select due.round_id, due.user_id from due
    on conflict do nothing
    returning l.round_id, l.user_id
  )
  select due.round_id, due.group_id, due.user_id, due.anon_key
    from due join claimed c on c.round_id = due.round_id and c.user_id = due.user_id;
$$;
revoke execute on function public.claim_open_pushes(int) from public, anon, authenticated;
grant execute on function public.claim_open_pushes(int) to postgres, service_role;

-- 12/25 문자·메일 발송은 토스 버전에 없다. 이미 손으로 지운 DB에서도 멈추지 않게 있을 때만 지운다.
select cron.unschedule(jobname) from cron.job where jobname = 'open-notifications';

-- 1분마다 보되, 보낼 것이 있을 때만 함수를 부른다. project_url과 service_role_key는 Vault에서 읽는다(docs/ops/toss.md).
select cron.schedule(
  'toss-open-push',
  '* * * * *',
  $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-open-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000
  )
  where exists (select 1 from public._due_open_pushes());
  $cron$
);

commit;
