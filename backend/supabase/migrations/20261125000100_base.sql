-- BE-01 기반: 설정 시각, 관리자 판별, 공개 프로필, 개인 설정, 아바타 버킷
-- Supabase는 public 테이블에 anon·authenticated 전체 권한을 기본으로 준다.
-- 그래서 테이블마다 먼저 전부 회수하고, 필요한 권한만 다시 준다.

-- 설정 시각 (한 행만) ----------------------------------------------------------
create table public.app_config (
  id                boolean primary key default true check (id),
  service_open_at   timestamptz not null,  -- 일반 사용자 가입·쓰기 시작 (그 전에는 관리자만)
  deadline_at       timestamptz not null,  -- 그룹 생성·참여, 선물 놓기·수정·삭제, 닉네임 수정 마감
  open_at           timestamptz not null,  -- 선물 개봉
  tree_deadline_at  timestamptz not null,  -- 공개 트리 카드 걸기 마감
  react_deadline_at timestamptz not null   -- 좋아요·고마워요 답장 마감
);

insert into public.app_config (service_open_at, deadline_at, open_at, tree_deadline_at, react_deadline_at) values (
  '2026-12-21 00:00:00+09',
  '2026-12-24 23:59:00+09',
  '2026-12-25 12:25:00+09',
  '2026-12-25 23:59:00+09',
  '2026-12-31 23:59:00+09'
);

alter table public.app_config enable row level security;
revoke all on public.app_config from anon, authenticated;
grant select on public.app_config to anon, authenticated;
create policy "app_config: anyone reads" on public.app_config
  for select using (true);

-- 관리자 판별 ------------------------------------------------------------------
-- app_metadata는 사용자가 바꿀 수 없다. user_metadata는 바꿀 수 있으니 쓰지 않는다.
create function public.is_admin() returns boolean
  language sql stable
  set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

-- 공개 전 잠금: 쓰기 정책과 RPC가 함께 확인한다. 관리자는 공개 전에도 쓸 수 있다(시험, 첫 카드 준비).
create function public.is_service_open() returns boolean
  language sql stable
  set search_path = ''
as $$
  select now() >= (select service_open_at from public.app_config) or public.is_admin();
$$;

-- 공개 프로필 ------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  -- 보이는 글자가 하나는 있어야 한다. btrim은 일반 공백만 지우므로 탭·전각 공백(U+3000)만 있는 경우는 정규식으로 막는다.
  nickname    text not null
              check (char_length(nickname) between 1 and 12 and nickname ~ '[^[:space:]　]'),
  avatar_path text,
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
-- 생성은 complete_profile로만 한다(user_settings와 한 트랜잭션). 직접 insert·delete 권한 없음.
grant update (nickname, avatar_path) on public.profiles to authenticated;

create policy "profiles: anyone reads" on public.profiles
  for select using (true);
create policy "profiles: owner updates" on public.profiles
  for update using (id = auth.uid())
  with check (
    id = auth.uid()
    and (avatar_path is null or avatar_path like auth.uid()::text || '/_%')  -- 본인 폴더 + 파일명 한 글자 이상
  );

-- 마감 후 닉네임 수정 불가 (사진은 계속). 정책은 바뀌기 전 값을 볼 수 없어서 트리거로 막는다.
-- 관리자 프로필 초기화(BE-13)는 security definer 함수라 current_user가 클라이언트 역할이 아니므로 통과한다.
create function public.lock_nickname_after_deadline() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.nickname is distinct from old.nickname
     and current_user in ('anon', 'authenticated')
     and now() >= (select deadline_at from public.app_config) then
    raise exception 'deadline_passed';
  end if;
  return new;
end;
$$;

create trigger profiles_lock_nickname_after_deadline
  before update of nickname on public.profiles
  for each row execute function public.lock_nickname_after_deadline();

-- 개인 설정 (본인만) -------------------------------------------------------------
create table public.user_settings (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  privacy_agreed_at   timestamptz not null,
  age14_agreed_at     timestamptz not null,
  kakao_notify        boolean not null default false,
  first_home_visit_at timestamptz
);

alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
grant select on public.user_settings to authenticated;
-- 사용자가 고칠 수 있는 열은 kakao_notify뿐이다. first_home_visit_at은 mark_home_visit으로만.
grant update (kakao_notify) on public.user_settings to authenticated;

create policy "user_settings: owner reads" on public.user_settings
  for select using (user_id = auth.uid());
create policy "user_settings: owner updates" on public.user_settings
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 프로필 완성: profiles·user_settings 두 행을 함께 만든다 ------------------------------
create function public.complete_profile(p_nickname text, p_avatar_path text, p_kakao_notify boolean)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;

  if p_avatar_path is not null and p_avatar_path not like v_uid::text || '/_%' then
    raise exception 'invalid_photo_path';
  end if;

  -- 버튼을 두 번 눌러 동시에 들어와도 에러가 profile_exists 하나로 나오도록,
  -- exists로 먼저 묻지 않고 insert를 시도한 뒤 들어갔는지로 판단한다.
  insert into public.profiles (id, nickname, avatar_path)
  values (v_uid, p_nickname, p_avatar_path)
  on conflict (id) do nothing;
  if not found then
    raise exception 'profile_exists';
  end if;

  -- 동의 체크는 프론트가 막는다. 서버는 동의한 시각만 기록한다.
  insert into public.user_settings (user_id, privacy_agreed_at, age14_agreed_at, kakao_notify)
  values (v_uid, now(), now(), coalesce(p_kakao_notify, false));
end;
$$;

-- 홈 첫 방문 시각: 비어 있을 때만 채운다 ------------------------------------------------
create function public.mark_home_visit() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  update public.user_settings
     set first_home_visit_at = now()
   where user_id = auth.uid()
     and first_home_visit_at is null;
end;
$$;

-- 아바타 버킷 (공개, 5MB, JPEG·PNG·WebP) ------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- 공개 버킷이라 남이 읽는 것은 공개 URL로 된다. 올리기·바꾸기·지우기는 본인 폴더({user_id}/)만.
-- select 정책은 본인 폴더만 준다. Storage는 덮어쓰기(upsert)·교체·삭제 때 기존 객체를 먼저 조회하므로,
-- 이것이 없으면 처음 올리기만 되고 바꾸기·지우기가 모두 막힌다(PR #5 리뷰).
create policy "avatars: owner selects" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: owner inserts" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_service_open());
create policy "avatars: owner updates" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
