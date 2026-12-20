# BE-01 기반: 설정 시각, 프로필, 개인 설정, 아바타

- 주차: 1주차 (11/25) · 우선순위: P0 · 계획: B1
- 근거: 요구사항 3절·4.2절·13절, 기술 4.1·4.2·5절
- 선행: 없음 · 이 작업을 쓰는 작업: 모든 BE·FE 작업

## 목적

Supabase 프로젝트를 만들고, 모든 기능이 기대는 세 가지를 준비한다. 마감·개봉 시각을 한곳에 두는 설정, 공개 프로필과 본인만 보는 개인 설정, 프로필 사진 저장소다.

## 동작 규칙

- 시각은 `app_config` 한 행에만 둔다: 공개 `2026-12-21 00:00:00+09`, 마감 `2026-12-24 23:59:00+09`, 개봉 `2026-12-25 12:25:00+09`, 걸기 마감 `2026-12-25 23:59:00+09`, 반응 마감 `2026-12-31 23:59:00+09`. 누구나(비로그인 포함) 읽을 수 있다.
- **공개 전 잠금 (기획 11/27)**: `is_service_open()` = `now() >= service_open_at` 또는 관리자. 공개 전에는 관리자만 `complete_profile`을 할 수 있다(일반 사용자는 `service_not_open`).
- **공개 프로필**(`profiles`): 닉네임과 사진만 둔다. 누구나 읽는다. 본인만 고친다. 닉네임은 1~12자이고 공백만은 안 된다. 중복은 허용한다. **닉네임 수정은 마감(`deadline_at`) 전까지**(기획 11/27), 사진은 언제든. 닉네임 금칙어·연락처 패턴 검사는 P1.
- **개인 설정**(`user_settings`): 필수 동의 두 개의 시각, 12/25 알림 연락처(휴대폰 번호·이메일과 각각의 인증 시각), 홈을 처음 연 시각. 본인만 읽는다. 사용자가 직접 고칠 수 있는 열은 없다. 연락처는 `verify_contact`·`clear_contact`, 홈 방문은 `mark_home_visit`으로만 쓴다.
- **연락처 (12/20 변경, 카카오톡 알림 대체)**: 사용자가 직접 입력한 휴대폰 번호(문자)와 이메일(메일)을 6자리 코드로 인증한 값만 저장한다. 카카오 계정 이메일은 쓰지 않는다.
  - **문자·메일 중 하나 이상 인증하면 "등록됨"이다.** 둘 다 등록할 수 있다.
  - 번호는 국내 휴대폰만, 숫자만 저장한다(`^01[016789][0-9]{7,8}$`). 이메일은 254자 이하, 기존 형식 검사와 같다.
  - 인증 코드: 5분 만료, 코드당 틀린 입력 5회. 코드는 bcrypt 해시로만 저장한다.
  - 상한(인증 메시지에만 적용, 개봉 발송과 별개): 같은 번호·주소 10분 3회, 계정당 하루(KST) 8회(문자·메일 합산), 채널별 전역 하루 상한(env `OTP_DAILY_CAP_SMS`·`OTP_DAILY_CAP_EMAIL`, 운영 300·100. 비어 있으면 적용하지 않는다).
  - 마지막 남은 연락처는 지울 수 없다(교체만). 개봉 시각 이후에는 발급·인증·삭제 모두 `deadline_passed`.
  - 수집 동의는 코드를 받기 전에 수단별로 받는다(FE-18). 인증을 마친 시각을 그 연락처의 수집 동의 시각으로 본다.
  - `kakao_notify` 열과 `kakao_tokens`는 12/25 이후에 지운다.
- 첫 가입 때 두 테이블의 행이 **함께** 생긴다. 하나만 생기는 경우가 없다.
- 프로필 사진은 공개 버킷 `avatars`에 `{user_id}/{파일명}`으로 저장한다. 본인 폴더에만 올리고 지울 수 있다. 5MB 이하, JPEG·PNG·WebP.

## 인터페이스

```sql
public.app_config(id boolean pk, service_open_at timestamptz, deadline_at timestamptz, open_at timestamptz,
                  tree_deadline_at timestamptz, react_deadline_at timestamptz)
public.is_admin() returns boolean
public.is_service_open() returns boolean  -- now() >= service_open_at or is_admin()
public.profiles(id uuid pk → auth.users, nickname text, avatar_path text null, created_at timestamptz)
public.user_settings(user_id uuid pk → auth.users, privacy_agreed_at timestamptz, age14_agreed_at timestamptz,
                     kakao_notify boolean /* 12/25 이후 삭제 */, first_home_visit_at timestamptz null,
                     phone text null, phone_verified_at timestamptz null, email text null, email_verified_at timestamptz null)
  -- phone ~ '^01[016789][0-9]{7,8}$', email: char_length <= 254, email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  -- (phone is null) = (phone_verified_at is null), (email is null) = (email_verified_at is null): 인증한 값만 저장된다
public.complete_profile(p_nickname text, p_avatar_path text) returns void
  -- 두 행을 한 트랜잭션으로 만든다. 동의 시각은 now(), 연락처는 비어 있다. 이미 있으면 'profile_exists'. 공개 전 일반 사용자는 'service_not_open'
  -- p_avatar_path가 '<본인 id>/파일명'이 아니면 'invalid_photo_path'. profiles 직접 수정도 같은 규칙
public.mark_home_visit() returns void
  -- first_home_visit_at이 비어 있을 때만 now()로 채운다
public.contact_otps(id uuid pk, user_id uuid → auth.users on delete cascade, channel text /* 'sms' | 'email' */,
                    target text, code_hash text, expires_at timestamptz, attempts int, consumed_at timestamptz null,
                    created_at timestamptz)  -- RLS 켬, 정책 없음
public.issue_contact_otp(p_user uuid, p_channel text, p_target text, p_code text) returns table (otp_id uuid, expires_at timestamptz)
  -- postgres·service_role만. 'invalid_channel', 개봉 후 'deadline_passed', 프로필 없음 'profile_required',
  -- 같은 대상 10분 3회 'rate_limited_target', 계정 하루(KST) 8회 'rate_limited_user'. 같은 채널의 쓰지 않은 이전 코드는 무효
public.void_contact_otp(p_otp uuid) returns void              -- postgres·service_role만. 발송에 실패한 코드를 무효로
public.contact_otps_sent_today(p_channel text) returns int    -- postgres·service_role만. 채널별 전역 상한 계산용
public.verify_contact(p_channel text, p_code text) returns text
  -- 로그인 사용자 본인. 'verified' | 'otp_not_found' | 'otp_expired' | 'otp_too_many_attempts' | 'otp_mismatch'
  -- (틀린 횟수가 남아야 해서 예외가 아니라 값으로 돌려준다). 예외: 'not_authenticated', 'invalid_channel', 'profile_required', 'deadline_passed'
  -- 맞으면 user_settings.phone|email과 *_verified_at을 같은 트랜잭션에서 쓴다
public.clear_contact(p_channel text) returns void
  -- 'not_authenticated', 'invalid_channel', 'deadline_passed', 마지막 남은 연락처면 'last_contact'
storage bucket 'avatars' (public)
```

**`POST /functions/v1/request-contact-code`** (사용자 JWT)
- 본문 `{ "channel": "sms" | "email", "target": string }`
- 번호는 하이픈·공백을 없애고 검사한다. 6자리 코드를 만든다. `issue_contact_otp`로 저장한 뒤 솔라피(문자)나 Resend(메일)로 보낸다.
- 응답 `200 { "expires_at" }`
- 오류
  - `400 invalid_channel | invalid_phone | invalid_email`
  - `401 unauthorized`
  - `409 profile_required | deadline_passed`
  - `429 rate_limited_target | rate_limited_user | daily_cap_reached`
  - `502 provider_failed`: 발송 실패. 그 코드는 무효로 만든다.
- 문구
  - 문자: `[Eveday] 인증번호 123456 (5분 안에 입력해 주세요)`(49바이트, SMS)
  - 메일 제목: `[Eveday] 이메일 인증번호`
- 함수 secret: `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_SENDER`, `RESEND_API_KEY`, `MAIL_FROM`(`noreply@eveday.space`), `OTP_DAILY_CAP_SMS`, `OTP_DAILY_CAP_EMAIL`.

연락처 변경(12/20)은 마이그레이션 `20261220002100_contact_verify.sql`이다. 되돌리기는 `backend/supabase/scripts/rollback_contact_verify.sql`. 11/29의 `notify_channel`/`set_notify_channel` 설계는 구현되지 않았고 이 변경으로 대체한다. 2027-01-31 파기(`purge.ts`)는 사용자를 지우므로 연락처와 `contact_otps`도 cascade로 지워진다.

`backend/`에서 `supabase init`으로 `backend/supabase/`를 만든다. 마이그레이션: `backend/supabase/migrations/20261125000100_base.sql`. 로컬 인증 설정(`backend/supabase/config.toml`)에 카카오 provider(구글은 P2)와 `site_url = http://localhost:5173`, 추가 redirect `http://localhost:5173/auth/callback`.

## 완료 조건

`backend/supabase/tests/database/base.test.sql`:
- [ ] `app_config`는 1행이고 세 시각이 위 값과 같다.
- [ ] `complete_profile` 첫 호출은 성공하고, 두 번째 호출은 `profile_exists`.
- [ ] 닉네임 13자, 공백만 있는 닉네임은 `23514`로 거부된다. 이모지 12개는 통과한다.
- [ ] 다른 사용자는 내 `user_settings`를 0행으로 보고, 내 `profiles`는 볼 수 있다.
- [ ] `user_settings.privacy_agreed_at`을 사용자가 직접 고치려 하면 `42501`.
- [ ] `mark_home_visit`을 두 번 불러도 첫 시각이 유지된다.

`backend/supabase/tests/database/base_guards.test.sql` (PR #5 리뷰, 11/27 기획 리뷰):
- [ ] 공개 전 일반 사용자의 `complete_profile`은 `service_not_open`, 관리자는 성공한다. `is_admin()`은 `user_metadata`를 보지 않는다.
- [ ] `complete_profile`의 사진 경로가 다른 사람 폴더, 폴더 없음, 파일명 없음(`<id>/`)이면 `invalid_photo_path`. 직접 update도 같은 경우 `42501`.
- [ ] 탭·전각 공백만 있는 닉네임은 `23514`.
- [ ] `first_home_visit_at`·`created_at` 직접 수정, `profiles` 직접 insert는 `42501`.
- [ ] 마감 후 닉네임 수정은 `deadline_passed`, 사진 수정은 된다. 관리자 초기화(definer)는 된다.
- [ ] Storage `avatars`: 본인 폴더는 올리기·조회·교체가 되고, 남의 폴더와 공개 전 올리기는 `42501`.

직접 확인 (Storage API, `user@local.test`):
- [ ] 본인 폴더에 올리기, 같은 경로 다시 올리기(`x-upsert`), 교체(`PUT`), 삭제가 모두 200. 남의 폴더는 막힌다.
- [ ] `complete_profile`을 동시에 5번 부르면 성공 1, 나머지는 모두 `profile_exists`.

`backend/supabase/tests/database/contact_verify.test.sql`:
- [x] 클라이언트는 코드 발급·`contact_otps` 조회·연락처 열 직접 수정이 `42501`. 프로필이 없으면 `profile_required`.
- [x] 틀린 코드는 `otp_mismatch`이고 아무것도 저장되지 않는다. 맞는 코드면 번호가 저장되고, 같은 코드를 다시 쓰면 `otp_not_found`.
- [x] 틀린 입력 5회 뒤에는 맞는 코드도 `otp_too_many_attempts`. 만료된 코드는 `otp_expired`.
- [x] 같은 번호 10분 4번째는 `rate_limited_target`, 계정 하루 9번째는 `rate_limited_user`.
- [x] 마지막 연락처 삭제는 `last_contact`. 개봉 후 발급은 `deadline_passed`.

`backend/supabase/functions/_shared/contact_test.ts`:
- [x] 번호·이메일 정규화, 6자리 코드, 인증 문자 49바이트.

직접 확인: QA 결과는 `docs/ops/deploy-sms-email-notify.md` 표(12/20, 1~3번 통과).

CI(`.github/workflows/ci.yml`): `backend/supabase/**` 변경 PR에서 작업 디렉터리 `backend`로 `supabase start` → `supabase test db`가 돈다.

## 범위 밖

- 마이페이지의 프로필 수정 화면(FE-12). 수정 권한 자체는 이 작업에서 만든다.
