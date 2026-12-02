-- BE-12 12/25 카톡 알림 발송 기록, 대상 조회, Cron
-- 발송은 Edge Function send-open-notifications가 service_role로 한다. 이 테이블은 클라이언트가 읽지도 쓰지도 못한다(정책 없음).

create table public.notification_logs (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  status     text not null check (status in ('sent', 'failed')),
  error      text,
  attempts   int not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.notification_logs enable row level security;
revoke all on public.notification_logs from anon, authenticated;

-- 알림을 켜고 토큰이 있는 사람. 이미 보냈는지는 함수가 notification_logs로 거른다.
create function public.notification_targets() returns setof uuid
  language sql stable
  set search_path = ''
as $$
  select s.user_id
  from public.user_settings s
  join public.kakao_tokens t on t.user_id = s.user_id
  where s.kakao_notify;
$$;

revoke execute on function public.notification_targets() from public, anon, authenticated;
grant execute on function public.notification_targets() to postgres, service_role;

-- Cron: 12/25 12:25 KST = 12/25 03:25 UTC. 프로젝트 URL과 service_role 키는 Vault(이름 project_url, service_role_key)에서 읽는다.
-- 시크릿이 없으면 연결한 문자열이 null이 되어 실행 때 실패할 뿐, 마이그레이션은 통과한다.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'open-notifications',
  '25 3 25 12 *',
  $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-open-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{"mode":"all"}'::jsonb
  );
  $cron$
);
