# BE-16 카카오 메시지 동의 연결

- 주차: 2주차 (11/30) · 우선순위: P0
- 근거: 요구사항 4.2·10절, [알림 받을 곳 설계](../../docs/superpowers/specs/2026-11-29-notify-channel-design.md)
- 선행: BE-01, BE-04 · 이 작업을 쓰는 작업: FE-18, BE-12

## 목적

로그인은 이제 `talk_message`를 요청하지 않는다(FE-02). 카톡 알림을 고르려는 사용자는 "권한 허용"으로 메시지 전송 동의만 따로 한다. 카카오가 돌려준 인가 코드를 토큰으로 바꿔, 로그인 때와 같은 방식으로 `kakao_tokens`에 저장한다.

## 동작 규칙

- 프론트가 `https://kauth.kakao.com/oauth/authorize?client_id=<REST API 키>&redirect_uri=<origin>/auth/kakao-consent&response_type=code&scope=talk_message&state=<무작위>`로 보낸다. `state` 확인은 프론트가 한다(FE-18).
- 함수는 사용자 JWT로 사용자를 확인한다. 카카오 identity가 없는 사용자는 `kakao_user_mismatch`.
- `code`를 `POST kauth.kakao.com/oauth/token`(`grant_type=authorization_code`, `client_id`, `client_secret`, `redirect_uri`, `code`)으로 바꾼다. `redirect_uri`는 authorize 때와 같아야 하며 카카오가 검사한다.
- 받은 access token으로 카카오 회원번호를 읽어 로그인 사용자의 카카오 identity id와 같은지 본다. 다르면 저장하지 않고 `kakao_user_mismatch`.
- 메시지 동의(`hasTalkMessageScope`)를 확인한다. 저장 규칙은 BE-04와 같다: 동의가 있으면 refresh token을 암호화해 사용자당 1행으로 덮어쓰고, 없으면 저장하지 않고 기존 행을 지우며 `notify_channel = 'kakao'`를 `null`로 되돌린다.
- 저장 로직은 `save-kakao-token`과 같은 공용 함수 하나를 쓴다. 두 함수가 따로 구현하지 않는다.

## 인터페이스

**`POST /functions/v1/connect-kakao-message`**
- 헤더 `Authorization: Bearer <사용자 JWT>`, 본문 `{ "code": string, "redirect_uri": string }`
- `200 { "talk_message": boolean }`
- `400 { "error": "missing_code" }`, `401 { "error": "unauthorized" }`, `403 { "error": "kakao_user_mismatch" }`, `502 { "error": "kakao_exchange_failed" }`

**공용 모듈 추가**
- `_shared/kakao.ts`: `exchangeKakaoCode(code, redirectUri) → { accessToken, refreshToken }`
- `_shared/kakao-tokens.ts`: `storeKakaoToken(admin, userId, kakaoUserId, refreshToken, talkMessage) → void`. 동의가 있으면 암호화해 upsert, 없으면 행 삭제와 `notify_channel` 되돌리기. `save-kakao-token`도 이 함수로 바꾼다(BE-04).

함수 secrets: BE-04와 같다(`KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`, `TOKEN_ENC_KEY`).

카카오 콘솔 Redirect URI에 `http://localhost:5173/auth/kakao-consent`와 스테이징·운영의 `<origin>/auth/kakao-consent`를 등록한다.

## 완료 조건

- [ ] 로컬에서 anon 키로 부르면 `401`. `code`가 없으면 `400 missing_code`.
- [ ] 메시지 동의를 거절했던 계정으로 "권한 허용" → 동의 화면에 "카카오톡 메시지 전송"만 보이고, 동의하면 `200 { talk_message: true }`, `kakao_tokens`에 1행, 관리자면 `send-kakao-test`가 도착한다.
- [ ] 이미 쓴 `code`나 틀린 `redirect_uri`로 부르면 `502 kakao_exchange_failed`이고 행이 바뀌지 않는다.
- [ ] 다른 카카오 계정으로 동의하면 `403 kakao_user_mismatch`이고 행이 생기지 않는다.
- [ ] 동의 후 같은 계정으로 다시 로그인(FE-02, `talk_message` 요청 없음)해도 `save-kakao-token`이 `talk_message: true`를 돌려주고 행이 유지된다. 동의가 사용자 단위로 남는다는 가정을 여기서 확인한다.

## 범위 밖

- 알림 받을 곳 화면(FE-18), 받을 곳 저장 RPC(BE-01)
