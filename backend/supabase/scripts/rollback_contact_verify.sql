-- 20261220002100_contact_verify.sql 되돌리기 (12/21 배포 실패 시). 운영에서 실행하기 전에 백업이 있는지 확인한다.
-- 등록된 연락처·인증 기록·notification_logs(채널별)는 지워진다. 카카오 경로(kakao_notify·kakao_tokens)는 그대로 남아 있다.
-- 실행 뒤 Edge Function 코드도 이전 커밋으로 되돌리고 스택을 다시 시작한다(docs/ops/deploy-sms-email-notify.md).
begin;

drop function public.claim_notifications(text, int, timestamptz);
drop function public.notification_targets();
drop function public.clear_contact(text);
drop function public.verify_contact(text, text);
drop function public.contact_otps_sent_today(text);
drop function public.void_contact_otp(uuid);
drop function public.issue_contact_otp(uuid, text, text, text);
drop function public._kst_today_start();
drop table public.contact_otps;

alter table public.user_settings
  drop constraint user_settings_phone_format,
  drop constraint user_settings_email_format,
  drop constraint user_settings_phone_verified,
  drop constraint user_settings_email_verified,
  drop column phone, drop column phone_verified_at, drop column email, drop column email_verified_at;

delete from public.notification_logs;
alter table public.notification_logs
  drop constraint notification_logs_pkey,
  drop column channel,
  drop column provider_message_id,
  add primary key (user_id);

-- 20261207001100_open_notifications.sql의 두 함수 그대로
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

delete from supabase_migrations.schema_migrations where version = '20261220002100';

commit;
