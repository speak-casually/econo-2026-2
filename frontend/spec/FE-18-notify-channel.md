# FE-18 12/25 알림 연락처 등록

- 주차: 2주차 (12/1), 12/20 문자·메일 인증으로 변경 · 우선순위: P0 · 화면: 시트(모든 화면 위, ⑩)
- 근거: 요구사항 4.2·10절, 12/20 결정(카카오톡 알림 → 문자 메인·메일 추가)
- 선행: FE-02, FE-03, BE-01 · 이 작업을 쓰는 작업: FE-05, FE-10, FE-12, FE-16

## 목적

12/25 12:25 개봉 알림을 받을 연락처를 등록하게 한다. 문자(휴대폰 번호)와 메일 중 **하나 이상을 인증하면 "등록됨"**이다. 연락처는 사용자가 직접 입력한다(카카오 계정 이메일은 쓰지 않는다).

## 화면과 동작

**언제 띄우나** (개봉 시각 전에만)
- 로그인했고 프로필이 있는데 등록되지 않았으면, 어느 화면이든 **닫을 수 없는 시트**를 띄운다.
  - 프로필 설정(`/profile*`)과 로그인 콜백(`/auth*`) 화면에서는 띄우지 않는다.
  - 한 방문에 사용자당 한 번 띄운다.
- 카드(FE-05)·선물(FE-10) 저장 시점 시트는 유지한다(같은 시트). 등록되지 않았으면 저장 전이나 첫 저장 뒤에 띄운다.
- 개봉 시각 이후에는 어디서도 띄우지 않는다.

**시트**
- 제목: "{개봉 시각}에 선물이 열리면 알려 드릴게요"
- 첫 화면: "받을 방법을 하나 이상 등록해 주세요", [문자로 받기] / [이메일로 받기]
- 고른 수단의 흐름:
  1. 수집 동의 체크: "12/25 개봉 알림 발송을 위해 {전화번호|이메일}을 수집해요. 2027-01-31에 삭제돼요". 체크해야 [인증번호 받기]가 켜진다.
  2. 입력 → [인증번호 받기](`request-contact-code`)
  3. 6자리 입력: 5분 남은 시간을 표시하고 [다시 받기]를 둔다.
  4. [확인](`verify_contact`)
- 첫 수단을 인증하면 "다른 수단도 추가할까요?"를 묻는다. [건너뛰기]로 닫힌다.
- **하나도 인증하기 전에는 닫히지 않는다.** 닫기 버튼이 없고, 바깥 누르기·Escape·뒤로 가기도 막는다.
- 탈출구는 둘뿐이다.
  - 설정을 불러오지 못하면 [다시 시도]와 [건너뛰기]를 보여 준다.
  - **하루 상한에 걸린 사람에게만** [나중에 하기]를 보여 준다. 그날은 코드를 받을 수 없어서다. 닫은 뒤에는 FE-16 배너와 마이페이지에서 다시 등록한다.
- 마이페이지(FE-12)에서 연 시트는 닫을 수 있다. 고른 수단의 입력부터 시작한다.

## 예외 처리

| 코드 | 문구 / 동작 |
|---|---|
| `invalid_phone` | "휴대폰 번호를 확인해 주세요" |
| `invalid_email` | "이메일 주소를 확인해 주세요" |
| `otp_mismatch` | "인증번호가 맞지 않아요" |
| `otp_expired`, `otp_not_found` | "인증번호가 만료됐어요. 다시 받아 주세요" |
| `otp_too_many_attempts` | "여러 번 틀렸어요. 인증번호를 다시 받아 주세요" |
| `rate_limited_target` (같은 대상 10분 3회) | "잠시 후 다시 시도해 주세요" |
| `rate_limited_user`, `daily_cap_reached` (하루 상한) | "인증번호 요청 한도를 넘었어요. 관리자에게 문의해 주세요" + [나중에 하기] |
| `provider_failed`, 네트워크 | "인증번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요" |
| `deadline_passed` | 시트를 닫는다 |
| `profile_required` | 프로필 설정으로 이동 |

## 사용하는 백엔드

- `user_settings` select(`phone, phone_verified_at, email, email_verified_at`)
- `POST /functions/v1/request-contact-code`
- `rpc('verify_contact', { p_channel, p_code })`, `rpc('clear_contact', { p_channel })` (BE-01)
- `tree_cards`(내 카드), `gift_box_contents`(`sender_id = 나`): 저장한 카드·선물이 있는지

## 만드는 것

- `validatePhone(raw): string | null`: 숫자만 남기고 국내 휴대폰이 아니면 `null`
- `validateEmail`(유지), `isRegistered(settings)`, `contactPromptTiming({ registered, beforeOpen, hasSaved })`, `maskPhone`, `maskEmail`
- `ContactSheet`, `NotifySheetProvider`(자동으로 띄우기)
- 지운 것: 카카오톡 라디오, [권한 허용], `/auth/kakao-consent`, `kakaoConsentUrl`, `connect-kakao-message` 호출. 로그인 `talk_message` scope는 12/25 이후에 지운다.

## 완료 조건

Vitest:
- [x] `validatePhone`: `"010-1234-5678"` → `"01012345678"`, `"02-123-4567"`·`"0101234"` → `null`
- [x] `contactPromptTiming`: 등록 안 됨·개봉 전 → 띄움, 등록됨·개봉 후 → 안 띄움
- [x] 서버 오류 코드 → 시트 문구 대응. 하루 상한 두 코드는 `limit_reached`

직접 확인 (12/20 QA, `docs/ops/deploy-sms-email-notify.md`):
- [x] 새 계정으로 프로필을 만든 직후 시트가 뜨고, 인증 전에는 닫히지 않는다.
- [x] 문자만 / 메일만 / 둘 다 등록한 각각의 상태에서 시트가 뜨지 않는다.
- [x] 틀린 코드, 만료, 다시 받기. 하루 상한에 걸린 사람에게만 [나중에 하기]가 보인다.
- [x] 등록 후 카드·선물을 저장해도 시트가 다시 뜨지 않는다. 개봉 후에는 뜨지 않는다.

## 범위 밖

- 구글 로그인 사용자 처리(구글 로그인은 P2)
- 메일·문자 발송(BE-01 `request-contact-code`, BE-12)
