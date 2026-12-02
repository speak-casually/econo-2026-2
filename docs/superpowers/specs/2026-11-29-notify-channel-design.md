# 알림 받을 곳 선택과 카카오 메시지 동의 흐름 설계

작성 2026-11-29 · 관련 명세: [BE-01](../../../backend/spec/BE-01-foundation.md), [BE-04](../../../backend/spec/BE-04-kakao-token.md), [BE-12](../../../backend/spec/BE-12-open-notifications.md), [BE-16](../../../backend/spec/BE-16-kakao-message-consent.md), [FE-02](../../../frontend/spec/FE-02-login.md), [FE-03](../../../frontend/spec/FE-03-profile-setup.md), [FE-05](../../../frontend/spec/FE-05-card-editor.md), [FE-10](../../../frontend/spec/FE-10-gift-editor.md), [FE-12](../../../frontend/spec/FE-12-my-page.md), [FE-16](../../../frontend/spec/FE-16-nudge-fallback.md), [FE-18](../../../frontend/spec/FE-18-notify-channel.md), [요구사항 4.2·10절](2026-11-25-requirements-design.md)

## 왜

12/25 12:25 개봉 알림이 **가입자 모두에게** 가야 한다. 지금 수단은 카톡 "나에게 보내기" 하나뿐이다. 카카오 로그인 동의 화면에서 "카카오톡 메시지 전송"(`talk_message`, 선택 동의)을 거절한 사용자는 알림을 받을 수 없다.

## 확인한 사실 (2026-11-28 로컬)

- 메시지 동의를 거절한 사용자의 토큰으로 보내면 `403 {"code":-402,"msg":"insufficient scopes.","required_scopes":["talk_message"]}`.
- 그 사용자가 다시 로그인하면 카카오는 전에 거절한 항목(메시지 전송, 프로필 사진, 카카오계정 이메일)을 "(필수)"로 표시하고, 모두 체크할 때까지 "동의하고 계속하기"가 꺼져 있다. 원인(추정): Supabase 카카오 OAuth는 항상 `scope=account_email profile_image profile_nickname`을 보내고(우리는 `talk_message`를 더 붙인다), 카카오는 명시적으로 요청한 항목 중 전에 거절한 것을 필수로 취급한다. 선택 항목 하나를 거절한 사용자가 다시 로그인하려면 전부 동의해야 하는 셈이다.
- 첫 로그인에서 이메일을 거절해도 가입은 된다(`email` null). `email_optional: true`이기 때문이다.
- `talk_message`를 필수 동의로 바꾸려면 카카오 심사가 필요하다. 조건이 분명하지 않고, 사업자 정보 노출이 알려진 반려 사유다.

## 목표 / 비목표 / 실패 조건

- 목표: 카드나 선물을 저장한 모든 사용자가 개봉 시각 전에 알림 받을 곳(카카오톡 또는 이메일)을 갖는다.
- 목표: 로그인이 사용자를 가두지 않는다. 무엇을 거절했든 다시 로그인할 수 있다.
- 목표: 메시지 동의를 거절한 사용자가 "권한 허용"으로 메시지 동의만 따로 할 수 있다.
- 목표: 마이페이지에서 개봉 시각 전까지 받을 곳을 바꿀 수 있다.
- 비목표: 이메일 소유 확인(인증 코드). **하지 않기로 결정**(2026-11-29). 오타 난 주소로는 메일이 가지 않는다. 알려진 한계로 둔다.
- 비목표: 두 수단 동시 수신, 웹 푸시, 문자, 구글 로그인(P2).
- 실패 조건: 카드나 선물을 저장한 사용자가 받을 곳 없이 개봉 시각을 맞는다(탭을 닫은 경우 제외, 이때는 다음 저장 때 다시 묻는다). `notify_channel = 'kakao'`인데 실제로는 보낼 수 없다.

## 결정 (사용자, 2026-11-29)

1. 카카오 앱은 백엔드 담당이 설정한 비즈 앱을 그대로 쓴다.
2. **접근 A**: 카카오 콘솔에서 프로필 사진과 카카오계정(이메일)을 **필수 동의**로 바꾼다. `talk_message`는 선택 동의로 둔다. 로그인 요청에서 `talk_message`를 뺀다(FE-02 `signInWithKakao`의 `scopes: 'talk_message'` 삭제). 이제 로그인 때 요청하는 항목은 모두 필수라서, 거절했다가 다시 로그인할 때 갇히는 일이 없다.
3. 메시지 동의는 **전용 흐름**(BE-16, FE-18)으로 받는다. 카카오 authorize에 `scope=talk_message`만 넣고, 새 Edge Function이 코드를 토큰으로 바꿔 저장한다.
4. `save-kakao-token`은 메시지 동의가 없는 토큰을 저장하지 않는다. 불변식: **"`kakao_tokens` 행이 있다" = "카톡을 보낼 수 있다"**.
5. 받을 곳은 가입 때 묻지 않는다. **처음 카드나 선물을 저장한 직후** 묻고, 고를 때까지 닫을 수 없다.
6. 이메일을 고르면 주소를 입력받아 저장한다. 확인 메일은 보내지 않는다.

## 접근 방법

| 방법 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **A. 로그인 항목 필수화 + 메시지 동의 전용 흐름 (선택)** | 콘솔에서 사진·이메일 필수, 로그인에서 `talk_message` 제외. "권한 허용"은 `scope=talk_message` authorize → BE-16 | 이미 검증한 비즈 앱 OAuth 경로를 그대로 쓴다. 로그인이 갇히지 않는다 | Edge Function 1개, Redirect URI, 프론트 환경 변수 1개 추가. 이메일·사진을 필수로 받는다 |
| B. 카카오 OIDC + `signInWithIdToken` | 프론트가 카카오 SDK로 직접 로그인하고 ID 토큰을 Supabase에 넘긴다. 요청 항목을 우리가 정한다 | 필수화 없이 요청 항목을 고를 수 있다 | 로그인 경로 전체를 다시 만든다. 백엔드 담당은 검증을 마친 비즈 앱 OAuth 경로 유지를 원한다. 기각 |
| C. 다시 로그인으로 동의 | "권한 허용" = `signInWithKakao` 재실행 | 새 서버 코드 없음 | 로그인에서 `talk_message`를 요청해야 해서, 이를 거절한 사용자가 재로그인 때 갇히는 문제가 그대로 남는다. 기각 |
| D. 앱에서 메시지 동의 강제 | 동의 없으면 진행 불가 | 카톡 100% | 선택 동의 거부를 이유로 서비스를 거부한다. 법·정책 위험. 제외 |

## 설계

### 데이터 (BE-01 변경)

`user_settings`:
- `kakao_notify` 삭제.
- `notify_channel text null check (notify_channel in ('kakao','email'))`. `null`은 아직 고르지 않음.
- `notify_email text null`, 최대 254자, 형식 `notify_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'`, `check (notify_channel is distinct from 'email' or notify_email is not null)`.
- 사용자가 직접 고칠 수 있는 열이 없어진다. 쓰기는 아래 RPC로만.

`complete_profile(p_nickname, p_avatar_path)`: `p_kakao_notify` 인자 삭제. `notify_channel`은 `null`로 시작한다.

새 RPC `set_notify_channel(p_channel text, p_email text) returns void` (`security definer`):
- 로그인 없음 `not_authenticated`, 프로필 없음 `profile_required`, `app_config.open_at` 이후 `deadline_passed`.
- `'kakao'`: 본인 `kakao_tokens` 행이 없으면 `kakao_not_ready`. 저장할 때 `notify_email = null`.
- `'email'`: 앞뒤 공백을 지운 뒤 형식이 틀리면 `invalid_email`.

새 RPC `kakao_message_ready() returns boolean` (`security definer`, 본인 행만): 본인 `kakao_tokens` 행이 있으면 `true`. 화면이 카카오톡 선택지를 켤지 정한다.

### 토큰 저장 (BE-04 변경, BE-16 신규)

- `save-kakao-token`(로그인 직후): 메시지 동의가 없으면 저장하지 않고 기존 행을 지운다. 그 사용자의 `notify_channel`이 `'kakao'`였으면 `null`로 되돌려 다시 묻게 한다. 응답은 그대로 `200 { ok, talk_message }`.
- `connect-kakao-message`(BE-16, "권한 허용" 뒤): `code`를 토큰으로 바꾸고, 카카오 회원번호가 로그인 사용자의 카카오 identity와 같은지 확인하고, 메시지 동의를 확인한 뒤 같은 방식으로 저장한다. 저장 로직은 `_shared`의 한 함수로 두 함수가 같이 쓴다.
- 카카오는 동의 여부를 사용자 단위로 관리한다(추정). 그래서 BE-16 뒤에 일반 로그인으로 받은 토큰도 `talk_message` 동의가 있는 것으로 보여야 한다. BE-16 완료 조건에서 확인한다.

### 흐름

**가입**: 로그인 → 프로필 설정(FE-03, 알림 토글 없음) → 가입 완료. 지금과 같다.

**받을 곳 묻기** (FE-18):
1. 처음 카드(FE-05)나 선물(FE-10)을 저장하는 데 성공하면, `notify_channel`이 `null`일 때 "알림 받을 곳" 시트를 띄운다.
2. 시트는 받을 곳을 저장할 때까지 닫히지 않는다. 닫기 버튼이 없고, 바깥 누르기·Escape·뒤로 가기로도 닫히지 않는다.
3. 탭을 닫아 `null`로 남았으면, 이후 카드·선물을 저장하기 전에 먼저 띄운다. 받을 곳을 저장하면 원래 저장을 이어 한다.
4. 개봉 시각 이후에는 띄우지 않는다.

"가입 때 묻기"를 버린 이유: 사용자가 아직 아무것도 만들지 않았을 때는 알림이 왜 필요한지 와닿지 않는다. 선물이나 카드를 막 만든 순간에는 "12/25에 열리면 알려 드릴게요"가 자연스럽다.

**권한 허용** (FE-18 → BE-16):
1. 시트의 "권한 허용"을 누르면 무작위 `state`와 돌아올 경로를 `sessionStorage`에 두고 `https://kauth.kakao.com/oauth/authorize?client_id=<REST 키>&redirect_uri=<origin>/auth/kakao-consent&response_type=code&scope=talk_message&state=<state>`로 보낸다.
2. 카카오가 메시지 전송 동의만 묻는다.
3. `/auth/kakao-consent`가 `state`를 확인하고 `connect-kakao-message`에 `{ code, redirect_uri }`를 보낸다.
4. 원래 화면으로 돌아가 시트를 다시 연다. 성공했으면 카카오톡 선택지가 켜져 있다.

### 12/25 발송 (BE-12 변경)

- `notify_channel = 'kakao'`이고 `kakao_tokens` 행이 있음 → 카톡.
- `notify_channel = 'email'` → `notify_email`로 메일. 본문은 카톡과 같은 문구에 홈 링크.
- `notification_logs`에 `channel` 열을 더한다. `retry_failed`는 채널과 상관없이 실패한 사람을 다시 보낸다.
- `notify_channel`이 `null`인 사람은 대상이 아니다. 홈 배너와 캘린더 추가(FE-16)로 보완한다.

### 개인정보

- 카카오 프로필 사진과 카카오계정 이메일은 필수 동의로 받지만 **서비스에 쓰지 않고 2027-01-31에 지운다**(코드도 카카오 사진을 읽지 않는다. 기본 아바타는 앱에 내장한 이미지). 필수로 받는 이유는 로그인 때 묻는 항목을 모두 필수로 맞춰, 선택 항목을 거절한 사용자가 재로그인에서 막히지 않게 하려는 것뿐이다. 예외: 이메일 입력란의 기본값으로 계정 이메일을 보여 준다. 저장은 사용자가 이메일을 골라 "저장"했을 때 `notify_email`에만 한다.
- 알림 수신용 이메일은 사용자가 이메일을 고른 경우에만 받는다.
- 개인정보 처리방침에 위 내용을 넣는다.

### 외부 설정 (사람이 할 일)

- 카카오 콘솔 동의항목: 프로필 사진, 카카오계정(이메일)을 필수 동의로 바꾼다. 이메일 필수는 비즈 앱 조건이고 2026-11-27에 전환을 마쳤다([kakao-check](../../ops/kakao-check.md)). `talk_message`는 선택 동의 그대로.
- 카카오 콘솔 Redirect URI: `http://localhost:5173/auth/kakao-consent`, 스테이징·운영의 `<origin>/auth/kakao-consent`를 등록한다.
- 프론트 환경 변수 `VITE_KAKAO_REST_API_KEY`(REST API 키). authorize 주소에 그대로 드러나는 공개 값이다. Client Secret은 Edge Function secret에만 둔다.
- 메일 발송 서비스 계정과 발신 도메인(미정, 아래).
- 스테이징·운영 DB가 생기기 전에 BE-04 변경이 들어가야 불변식이 처음부터 맞는다. 로컬 DB는 `supabase db reset`으로 맞춘다.

## 구현자에게 맡기는 것

- RPC 내부 구현, 마이그레이션 나누기, pgTAP·Deno 테스트 구성, 컴포넌트 파일 배치.
- 시트 세부 레이아웃(375px 기준, FE 공통 규칙).

## 미해결

- 메일 발송 서비스 선택(예: Resend)과 무료 한도로 예상 인원을 감당하는지.
- 발신 도메인. 아직 도메인이 없다. **미결정, 12/7까지 도메인 구매 또는 Gmail SMTP(하루 약 500통) 중 결정**한다. `*.vercel.app`만으로는 발신 도메인 인증이 안 돼 Resend 같은 서비스는 계정 주인에게만 보낼 수 있다(일반 정책, 추정). 정해지기 전에는 P0 이메일 채널과 12/10 리허설이 막힌다.
- 백엔드 담당과 BE-01·BE-04·BE-12·BE-16 변경 분담.
