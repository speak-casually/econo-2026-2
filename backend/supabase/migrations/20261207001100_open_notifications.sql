-- BE-12 12/25 카톡 알림 발송 기록, 대상 조회, Cron
-- 발송은 Edge Function send-open-notifications가 service_role로 한다. 이 테이블은 클라이언트가 읽지도 쓰지도 못한다(정책 없음).

create table public.notification_logs (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  status     text not null check (status in ('sending', 'sent', 'failed')),  -- sending: 보내기 전에 잡아 둔 상태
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

-- 보낼 사람을 보내기 전에 sending으로 잡고 그 id를 돌려준다. 1인 1통을 여기서 지킨다.
-- 두 실행이 겹쳐도 같은 행을 두 번 잡지 못한다: 뒤 실행은 앞 실행의 행 잠금을 기다린 뒤 status를 다시 보고 건너뛴다.
-- 발송 뒤 sent/failed 기록이 실패하면 sending으로 남고 다시 잡히지 않는다(두 번 보내느니 안 보낸다). 운영자가 로그로 확인한다.
-- all: 기록이 없거나 failed인 대상, retry_failed: failed인 대상만.
-- 한 번에 p_limit명까지만 잡는다. 함수는 빈 결과가 올 때까지 잡고 보내기를 되풀이한다.
--   PostgREST 응답 한도(1000행)에 잘리지 않는다. 함수는 동시 발송 수(5)만큼 잡아, 실행이 죽어도
--   sending으로 남는 사람은 그 순간 보내던 사람뿐이다. 아직 보내지 않은 사람은 잡히지 않은 채라 다시 부르면 잡힌다.
-- p_before(실행 시작 시각) 뒤에 failed가 된 사람은 다시 잡지 않는다. 한 실행 안에서 같은 사람을 되풀이해 잡지 않게 한다.
create function public.claim_notifications(p_mode text, p_limit int default 100, p_before timestamptz default now())
  returns setof uuid
  language plpgsql
  set search_path = ''
as $$
begin
  if p_mode = 'all' then
    return query
      insert into public.notification_logs as l (user_id, status)
      select t.id, 'sending'
        from public.notification_targets() as t(id)
        left join public.notification_logs x on x.user_id = t.id
       where x.user_id is null or (x.status = 'failed' and x.updated_at <= p_before)
       order by t.id
       limit p_limit
      on conflict (user_id) do update
        set status = 'sending', error = null, attempts = l.attempts + 1, updated_at = now()
        where l.status = 'failed' and l.updated_at <= p_before
      returning l.user_id;
  elsif p_mode = 'retry_failed' then
    return query
      update public.notification_logs as l
         set status = 'sending', error = null, attempts = l.attempts + 1, updated_at = now()
       where l.status = 'failed' and l.updated_at <= p_before
         and l.user_id in (select x.user_id
                             from public.notification_logs x
                             join public.notification_targets() as t(id) on t.id = x.user_id
                            where x.status = 'failed' and x.updated_at <= p_before
                            order by x.user_id
                            limit p_limit)
      returning l.user_id;
  else
    raise exception 'invalid_mode';
  end if;
end;
$$;

revoke execute on function public.claim_notifications(text, int, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_notifications(text, int, timestamptz) to postgres, service_role;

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
    body := '{"mode":"all"}'::jsonb,
    -- 기본 5초면 발송이 끝나기 전에 끊긴다. 겹쳐 실행돼도 claim_notifications가 1인 1통을 지킨다.
    timeout_milliseconds := 300000
  );
  $cron$
);
