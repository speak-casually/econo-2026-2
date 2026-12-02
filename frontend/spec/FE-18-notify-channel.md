# FE-18 알림 받을 곳

- 주차: 2주차 (12/1) · 우선순위: P0 · 화면: 시트(②·⑧ 위, ⑩)
- 근거: 요구사항 4.2·10절, [알림 받을 곳 설계](../../docs/superpowers/specs/2026-11-29-notify-channel-design.md)
- 선행: FE-02, FE-05, BE-01, BE-16 · 이 작업을 쓰는 작업: FE-10, FE-12, FE-16 (FE-05에는 이 작업에서 연결한다)

## 목적

12/25 12:25 개봉 알림을 카카오톡과 이메일 중 어디로 받을지 고르게 한다. 카드나 선물을 처음 저장한 사람은 반드시 하나를 고른다. 카카오톡 메시지 동의가 없는 사람은 여기서 동의만 따로 할 수 있다.

## 화면과 동작

**언제 띄우나** (개봉 시각 전, `notify_channel`이 `null`일 때만)
- 저장한 카드나 선물이 아직 없는 사람이 카드(FE-05)나 선물(FE-10)을 저장하는 데 성공하면, 저장 직후 띄운다. 저장 뒤 원래 가는 화면으로 이동하고 그 위에 띄운다.
- 이미 저장한 카드나 선물이 있는데 `null`이면(시트에서 탭을 닫은 경우 등), 카드·선물 저장 버튼을 누를 때 저장 요청 **전에** 띄운다. 받을 곳을 저장하면 시트가 닫히고 원래 저장을 이어 한다.
- 개봉 시각 이후에는 어디서도 띄우지 않는다.

**시트**
- 제목 "12/25 12:25에 선물이 열리면 어디로 알려 드릴까요?" (시각은 `app_config.open_at`을 KST로 표시)
- 라디오 2개:
  - "카카오톡": `kakao_message_ready()`가 `false`면 비활성. 옆에 "권한 허용" 버튼(항상 활성).
  - "이메일": 고르면 입력란이 열린다. 기본값은 `session.user.email`(카카오계정 이메일. 필수 동의 전환(11/27) 전에 이메일을 거절한 팀·스테이징 계정은 `null`일 수 있어, 그때는 빈 입력란으로 시작한다). 형식이 틀리면 "이메일 주소를 확인해 주세요"를 보여 주고 저장 버튼을 끈다.
- "저장"은 유효한 선택이 있을 때만 켜진다. `set_notify_channel` 성공 후 시트를 닫는다.
- **받을 곳을 저장하기 전에는 닫히지 않는다.** 닫기 버튼이 없고, 바깥을 누르거나 Escape를 눌러도, 뒤로 가기를 눌러도 시트가 그대로 있다. 이미 받을 곳이 저장된 상태에서 연 시트(FE-12)만 닫기 버튼이 있다. 단, 받을 곳 설정을 불러오지 못하면 [다시 시도]와 [건너뛰기]를 보여 주고 뒤로 가기도 막지 않는다(막다른 화면을 피하려고).
- 안내 "이메일은 입력한 주소로만 보내요. 주소를 다시 확인해 주세요".

**권한 허용**
- 누르면 무작위 `state`와 지금 경로를 `sessionStorage`에 두고 `https://kauth.kakao.com/oauth/authorize?client_id=<VITE_KAKAO_REST_API_KEY>&redirect_uri=<origin>/auth/kakao-consent&response_type=code&scope=talk_message&state=<state>`로 이동한다.
- `/auth/kakao-consent`(로그인 필요): 주소의 `state`가 저장한 값과 같은지 본다. 같고 `code`가 있으면 `connect-kakao-message`에 `{ code, redirect_uri }`를 보낸다. 끝나면 저장해 둔 경로로 돌아가 시트를 다시 연다. `sessionStorage`의 값은 지운다. 저장해 둔 값이 아예 없으면(시트에서 온 게 아니면) `/`로 가고 시트를 열지 않는다. 개봉 시각 이후에 돌아오면 시트는 열자마자 닫힌다.
- 돌아온 뒤 `talk_message: true`면 "카카오톡"이 켜지고 선택된 상태로 열린다.

**마이페이지 (FE-12)**: 같은 시트를 재사용해 지금 받을 곳을 보여 주고 바꾼다. 개봉 시각 이후에는 바꿀 수 없다.

## 사용하는 백엔드

- `user_settings` select(`notify_channel, notify_email`), `rpc('kakao_message_ready')`, `rpc('set_notify_channel', { p_channel, p_email })` (BE-01)
- `POST /functions/v1/connect-kakao-message` (BE-16)
- `tree_cards`(내 카드), `gift_box_contents`(`sender_id = 나`): 저장한 카드·선물이 있는지

## 예외 처리

| 상황 | 문구 / 동작 |
|---|---|
| `kakao_not_ready` | "카카오톡 메시지 권한을 먼저 허용해 주세요" |
| `invalid_email` | "이메일 주소를 확인해 주세요" |
| `profile_required` | 프로필 설정으로 이동 |
| `deadline_passed` | 시트를 닫는다(개봉 후에는 묻지 않는다) |
| 카카오에서 취소(`error=access_denied`), `talk_message: false` | 시트로 돌아와 "메시지 전송에 동의해야 카카오톡으로 받을 수 있어요" |
| `state` 불일치, `code` 없음 | 시트로 돌아와 "다시 시도해 주세요" |
| `kakao_user_mismatch` | "로그인한 카카오 계정으로 허용해 주세요" |
| `kakao_exchange_failed`, 네트워크 오류 | "카카오 연결에 실패했어요. 잠시 후 다시 시도해 주세요" |

## 만드는 것

- `notifyPromptTiming({ channel, beforeOpen, hasSaved }): 'before_save' | 'after_save' | null`
- `validateEmail(raw: string): 'invalid' | null` (앞뒤 공백 제거 후, 254자 이하, BE-01 형식 검사와 같은 규칙)
- `kakaoConsentUrl({ restKey, origin, state }): string`
- `NotifyChannelSheet`, `KakaoConsentCallbackPage`

## 완료 조건

Vitest:
- [ ] `notifyPromptTiming`: `null`·개봉 전·저장 없음 → `after_save`, `null`·개봉 전·저장 있음 → `before_save`, `'email'` → `null`, 개봉 후 → `null`
- [ ] `validateEmail`: `" a@b.co "` → `null`, `"a@b"`·`"a b@c.d"`·`""` → `invalid`, 255자 → `invalid`
- [ ] `kakaoConsentUrl`에 `scope=talk_message`, `response_type=code`, 인코딩된 `redirect_uri`가 있다.

직접 확인:
- [ ] 새 계정으로 첫 카드를 걸면 시트가 뜨고, 바깥 누르기·Escape·뒤로 가기로 닫히지 않는다. 이메일을 저장하면 닫힌다.
- [ ] 시트에서 탭을 닫고 다시 들어와 선물을 저장하려 하면 저장 전에 시트가 뜬다.
- [ ] 메시지 동의가 없는 계정에서 "카카오톡"은 꺼져 있고, "권한 허용" → 카카오 동의 → 같은 화면으로 돌아와 시트가 다시 열리고 "카카오톡"을 고를 수 있다.
- [ ] 개봉 시각 이후에는 카드를 걸어도 시트가 뜨지 않는다.

## 범위 밖

- 이메일 소유 확인(하지 않기로 결정). 오타 난 주소로는 메일이 가지 않는다.
- 구글 로그인 사용자 처리(구글 로그인은 P2)
- 메일 발송(BE-12)
