-- BE-01·BE-12 변경 (12/20): 개봉 알림을 카카오톡에서 문자(메인)·메일(추가)로 바꾼다.
-- 연락처는 사용자가 직접 입력하고 6자리 코드로 인증한 값만 저장한다. 문자·메일 중 하나 이상 인증하면 "등록됨"이다.
-- kakao_notify 열과 kakao_tokens는 12/25 이후에 지운다(대체 경로 보존).

-- 받을 곳 -----------------------------------------------------------------------------------------
alter table public.user_settings
  add column phone             text,
  add column phone_verified_at timestamptz,
  add column email             text,
  add column email_verified_at timestamptz,
  add constraint user_settings_phone_format check (phone ~ '^01[016789][0-9]{7,8}$'),
  add constraint user_settings_email_format check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- 인증을 마친 값만 저장된다
  add constraint user_settings_phone_verified check ((phone is null) = (phone_verified_at is null)),
  add constraint user_settings_email_verified check ((email is null) = (email_verified_at is null));
-- 사용자는 이 열을 직접 쓸 수 없다(update 권한은 kakao_notify뿐). verify_contact·clear_contact로만 바뀐다.

-- 인증 코드 ---------------------------------------------------------------------------------------
create table public.contact_otps (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  channel     text not null check (channel in ('sms', 'email')),
  target      text not null,
  code_hash   text not null,
  expires_at  timestamptz not null,
  attempts    int not null default 0,
  consumed_at timestamptz,  -- 인증 성공, 새 코드 발급, 발송 실패 때 채운다. 채워진 코드는 다시 쓸 수 없다
  created_at  timestamptz not null default now()
);
create index contact_otps_user_channel on public.contact_otps (user_id, channel, created_at desc);
create index contact_otps_target on public.contact_otps (target, created_at desc);
create index contact_otps_channel_created on public.contact_otps (channel, created_at);

alter table public.contact_otps enable row level security;
revoke all on public.contact_otps from anon, authenticated;  -- 정책 없음: 클라이언트는 읽지도 쓰지도 못한다

-- KST 기준 오늘 0시
create function public._kst_today_start() returns timestamptz
  language sql stable
  set search_path = ''
as $$
  select (date_trunc('day', now() at time zone 'Asia/Seoul')) at time zone 'Asia/Seoul';
$$;
revoke execute on function public._kst_today_start() from public, anon, authenticated;
grant execute on function public._kst_today_start() to postgres, service_role;

-- 코드를 저장한다. request-contact-code(service_role)만 부른다. 발송은 함수가 한다.
-- 상한(인증 메시지에만 적용, 개봉 발송과 별개): 같은 대상 10분 3회, 같은 사용자 하루(KST) 8회(문자·메일 합산).
-- 채널별 전역 하루 상한은 env 값이라 함수가 contact_otps_sent_today로 센다.
create function public.issue_contact_otp(p_user uuid, p_channel text, p_target text, p_code text)
  returns table (otp_id uuid, expires_at timestamptz)
  language plpgsql
  set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_channel not in ('sms', 'email') then raise exception 'invalid_channel'; end if;
  if now() >= (select open_at from public.app_config) then raise exception 'deadline_passed'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'profile_required'; end if;
  -- 같은 사용자의 발급은 차례로 센다(동시에 눌러도 상한을 넘지 않게)
  perform pg_advisory_xact_lock(hashtext('contact_otp:' || p_user::text));
  if (select count(*) from public.contact_otps
       where target = p_target and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'rate_limited_target';
  end if;
  if (select count(*) from public.contact_otps
       where user_id = p_user and created_at >= public._kst_today_start()) >= 8 then
    raise exception 'rate_limited_user';
  end if;
  update public.contact_otps set consumed_at = now()
   where user_id = p_user and channel = p_channel and consumed_at is null;
  return query
    insert into public.contact_otps (user_id, channel, target, code_hash, expires_at)
    values (p_user, p_channel, p_target, extensions.crypt(p_code, extensions.gen_salt('bf')), now() + interval '5 minutes')
    returning id, expires_at;
end;
$$;
revoke execute on function public.issue_contact_otp(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.issue_contact_otp(uuid, text, text, text) to postgres, service_role;

-- 발송에 실패한 코드는 쓰지 못하게 한다(상한 횟수에는 남는다)
create function public.void_contact_otp(p_otp uuid) returns void
  language sql
  set search_path = ''
as $$
  update public.contact_otps set consumed_at = now() where id = p_otp and consumed_at is null;
$$;
revoke execute on function public.void_contact_otp(uuid) from public, anon, authenticated;
grant execute on function public.void_contact_otp(uuid) to postgres, service_role;

create function public.contact_otps_sent_today(p_channel text) returns int
  language sql stable
  set search_path = ''
as $$
  select count(*)::int from public.contact_otps where channel = p_channel and created_at >= public._kst_today_start();
$$;
revoke execute on function public.contact_otps_sent_today(text) from public, anon, authenticated;
grant execute on function public.contact_otps_sent_today(text) to postgres, service_role;

-- 로그인 사용자가 받은 코드를 확인한다. 틀린 횟수가 남아야 하므로 결과는 예외가 아니라 값으로 돌려준다.
-- 'verified' | 'otp_not_found' | 'otp_expired' | 'otp_too_many_attempts' | 'otp_mismatch'
create function public.verify_contact(p_channel text, p_code text) returns text
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_otp public.contact_otps;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_channel not in ('sms', 'email') then raise exception 'invalid_channel'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'profile_required'; end if;
  if now() >= (select open_at from public.app_config) then raise exception 'deadline_passed'; end if;

  select * into v_otp from public.contact_otps
   where user_id = v_uid and channel = p_channel and consumed_at is null
   order by created_at desc limit 1
   for update;
  if not found then return 'otp_not_found'; end if;
  if v_otp.expires_at <= now() then return 'otp_expired'; end if;
  if v_otp.attempts >= 5 then return 'otp_too_many_attempts'; end if;

  if v_otp.code_hash <> extensions.crypt(coalesce(p_code, ''), v_otp.code_hash) then
    update public.contact_otps set attempts = attempts + 1 where id = v_otp.id;
    return case when v_otp.attempts + 1 >= 5 then 'otp_too_many_attempts' else 'otp_mismatch' end;
  end if;

  update public.contact_otps set consumed_at = now() where id = v_otp.id;
  if p_channel = 'sms' then
    update public.user_settings set phone = v_otp.target, phone_verified_at = now() where user_id = v_uid;
  else
    update public.user_settings set email = v_otp.target, email_verified_at = now() where user_id = v_uid;
  end if;
  return 'verified';
end;
$$;
revoke execute on function public.verify_contact(text, text) from public, anon;
grant execute on function public.verify_contact(text, text) to authenticated;

-- 연락처 하나를 지운다. 마지막 남은 하나는 지울 수 없다(교체만).
create function public.clear_contact(p_channel text) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_s public.user_settings;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_channel not in ('sms', 'email') then raise exception 'invalid_channel'; end if;
  if now() >= (select open_at from public.app_config) then raise exception 'deadline_passed'; end if;
  select * into v_s from public.user_settings where user_id = v_uid for update;
  if (p_channel = 'sms' and v_s.email_verified_at is null) or (p_channel = 'email' and v_s.phone_verified_at is null) then
    raise exception 'last_contact';
  end if;
  if p_channel = 'sms' then
    update public.user_settings set phone = null, phone_verified_at = null where user_id = v_uid;
  else
    update public.user_settings set email = null, email_verified_at = null where user_id = v_uid;
  end if;
end;
$$;
revoke execute on function public.clear_contact(text) from public, anon;
grant execute on function public.clear_contact(text) to authenticated;

-- 개봉 알림 (BE-12): 인증된 채널마다 1통 -------------------------------------------------------------
-- 기존 기록(카카오)은 없다. 키를 (user_id, channel)로 바꾼다.
delete from public.notification_logs;
alter table public.notification_logs
  drop constraint notification_logs_pkey,
  add column channel text not null check (channel in ('sms', 'email')),
  add column provider_message_id text,
  add primary key (user_id, channel);

drop function public.claim_notifications(text, int, timestamptz);
drop function public.notification_targets();

create function public.notification_targets() returns table (user_id uuid, channel text, target text)
  language sql stable
  set search_path = ''
as $$
  select s.user_id, 'sms', s.phone from public.user_settings s where s.phone_verified_at is not null
  union all
  select s.user_id, 'email', s.email from public.user_settings s where s.email_verified_at is not null;
$$;
revoke execute on function public.notification_targets() from public, anon, authenticated;
grant execute on function public.notification_targets() to postgres, service_role;

-- 보낼 (사람, 채널)을 보내기 전에 sending으로 잡고 돌려준다. 채널마다 1통을 여기서 지킨다.
-- 겹친 실행·기록 실패·중간 종료 때의 동작은 이전과 같다(BE-12, runbook).
create function public.claim_notifications(p_mode text, p_limit int default 100, p_before timestamptz default now())
  returns table (user_id uuid, channel text)
  language plpgsql
  set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_mode = 'all' then
    return query
      insert into public.notification_logs as l (user_id, channel, status)
      select t.user_id, t.channel, 'sending'
        from public.notification_targets() t
        left join public.notification_logs x on x.user_id = t.user_id and x.channel = t.channel
       where x.user_id is null or (x.status = 'failed' and x.updated_at <= p_before)
       order by t.user_id, t.channel
       limit p_limit
      on conflict (user_id, channel) do update
        set status = 'sending', error = null, attempts = l.attempts + 1, updated_at = now()
        where l.status = 'failed' and l.updated_at <= p_before
      returning l.user_id, l.channel;
  elsif p_mode = 'retry_failed' then
    return query
      update public.notification_logs as l
         set status = 'sending', error = null, attempts = l.attempts + 1, updated_at = now()
        from (select x.user_id, x.channel
                from public.notification_logs x
                join public.notification_targets() t on t.user_id = x.user_id and t.channel = x.channel
               where x.status = 'failed' and x.updated_at <= p_before
               order by x.user_id, x.channel
               limit p_limit) pick
       where l.user_id = pick.user_id and l.channel = pick.channel
         and l.status = 'failed' and l.updated_at <= p_before
      returning l.user_id, l.channel;
  else
    raise exception 'invalid_mode';
  end if;
end;
$$;
revoke execute on function public.claim_notifications(text, int, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_notifications(text, int, timestamptz) to postgres, service_role;
