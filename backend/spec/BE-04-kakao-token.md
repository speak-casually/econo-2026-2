# BE-04 카카오 토큰 저장·테스트 발송

- 주차: 1주차 (11/26) · 우선순위: P0 · 계획: B4
- 근거: 요구사항 4.2·10절, 기술 4.4절
- 선행: BE-01, BE-00 · 이 작업을 쓰는 작업: FE-02, BE-12, BE-16

## 목적

12/25에 카톡을 보내려면 사용자의 카카오 refresh token이 필요하다. Supabase는 이 토큰을 보관해 주지 않고 로그인 직후에만 준다. 그래서 로그인 직후 받아서 암호화해 저장하고, 실제로 보낼 수 있는지 시험하는 함수를 만든다.

## 동작 규칙

- 토큰은 AES-GCM(256비트)으로 암호화해 `kakao_tokens`에 저장한다. 키는 함수 secret `TOKEN_ENC_KEY`(base64 32바이트, 길이가 다르면 거부)에 둔다. 매번 새 IV를 쓰고, `user_id`를 AAD로 넣어 암호문을 다른 사용자 행으로 옮기면 복호화가 실패한다.
- 함수는 시작할 때 `TOKEN_ENC_KEY`(그리고 `send-kakao-test`는 `SITE_URL`)를 검사한다. 없거나 깨졌으면 카카오를 부르기 전에 `500 server_misconfigured`로 멈춘다.
- `kakao_tokens`는 RLS를 켜고 정책을 두지 않는다. 클라이언트는 읽지도 쓰지도 못하고, Edge Function(`service_role`)만 접근한다.
- 저장 전에 토큰이 진짜인지 확인한다: 토큰을 한 번 갱신하고, 카카오 회원번호가 로그인한 사용자의 카카오 identity와 같은지 본다. 다르면 저장하지 않는다.
- 갱신 응답에 새 refresh token이 오면(만료 1개월 미만일 때) 그것을 저장한다.
- 사용자가 다시 로그인하면 기존 행을 덮어쓴다(사용자당 1행).
- `talk_message` 동의 여부를 함께 돌려준다.
- **동의가 없는 토큰은 저장하지 않는다.** 기존 행이 있으면 지우고, 그 사용자의 `user_settings.notify_channel`이 `'kakao'`였으면 `null`로 되돌려 다시 묻게 한다(FE-18). 불변식: "`kakao_tokens` 행이 있다" = "카톡을 보낼 수 있다"([설계](../../docs/superpowers/specs/2026-11-29-notify-channel-design.md)). 로그인은 `talk_message`를 요청하지 않으므로(FE-02) 동의는 BE-16 흐름으로 받는다. 동의 조회가 실패하면 동의 없음으로 본다(지금 코드는 `false`를 돌려주고 저장은 한다. BE-16에서 이 불변식에 맞춘다).
- 저장·삭제는 `_shared/kakao-tokens.ts`의 `storeKakaoToken`으로 한다. BE-16도 같은 함수를 쓴다.
- 테스트 발송은 관리자만, 호출한 본인에게만 보낸다.

## 인터페이스

```sql
public.kakao_tokens(user_id uuid pk → auth.users on delete cascade, kakao_user_id text,
                    enc_refresh_token text, iv text, updated_at timestamptz)
```

**`POST /functions/v1/save-kakao-token`**
- 헤더 `Authorization: Bearer <사용자 JWT>`, 본문 `{ "refresh_token": string }`
- `200 { "ok": true, "talk_message": boolean }`
- `400 { "error": "missing_token" }`, `401 { "error": "unauthorized" }`, `403 { "error": "kakao_user_mismatch" }`, `502 { "error": "kakao_refresh_failed" }`, `500 { "error": "save_failed" }`

**`POST /functions/v1/send-kakao-test`**
- 관리자만. 본인에게 지금 1통.
- `200 { "ok": true }`, `401 { "error": "unauthorized" }`, `403 { "error": "forbidden" }`, `404 { "error": "no_token" }`, `500 { "error": "read_failed" }`(토큰 조회 DB 오류), `502 { "error": "kakao_send_failed" }`(갱신된 refresh token 저장 실패 포함)

두 함수 공통: `500 { "error": "server_misconfigured" }`(secret 없음·깨짐), `502 { "error": "auth_unavailable" }`(인증 서버 장애. 잘못된 토큰은 `401`). 모든 응답은 JSON이고 CORS 헤더가 붙는다.

**공용 모듈** (BE-12도 쓴다)
- `_shared/crypto.ts`: `importTokenKey(keyB64) → CryptoKey`(32바이트가 아니면 reject), `encryptToken(plain, key, userId) → { ciphertext, iv }`, `decryptToken(ciphertext, iv, key, userId) → string`
- `_shared/http.ts`: `json(status, body)`, `getCaller(admin, req) → User | Response`(토큰 문제 401, 인증 서버 장애 502)
- `_shared/kakao.ts`: `refreshKakaoToken(refreshToken) → { accessToken, refreshToken | null }`, `fetchKakaoUserId(accessToken) → string`, `hasTalkMessageScope(accessToken) → boolean`, `buildMemoTemplate(text, url) → string`(본문 200자로 자름), `sendKakaoMemo(accessToken, templateJson) → void`

함수 secrets: `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`, `TOKEN_ENC_KEY`(base64 32바이트), `SITE_URL`.

## 완료 조건

- [ ] `deno check backend/supabase/functions/*/index.ts`, `deno test backend/supabase/functions/` 통과: 암호화 왕복, 매번 다른 IV, 틀린 키로 복호화 실패, 32바이트 아닌 키 거부, 다른 `user_id`로 복호화 실패, getUser 401·502 구분, 메모 템플릿 형식, 250자 본문이 200자로 잘림.
- [ ] 로컬에서 anon 키로 `save-kakao-token`을 부르면 `401`.
- [ ] 스테이징에서 메시지 동의를 마친(BE-16) 계정으로 카카오 로그인 후 `kakao_tokens`에 1행이 있고, 관리자 계정으로 `send-kakao-test`를 부르면 메시지가 도착한다(통합 확인에서).
- [ ] 같은 계정으로 다시 로그인해도 행은 1개다.
- [ ] 메시지 동의가 없는 계정으로 로그인하면 `200 { ok: true, talk_message: false }`이고 행이 생기지 않는다. 그 계정에 행이 있었으면 지워지고, `notify_channel = 'kakao'`는 `null`이 된다.

## 범위 밖

- 12/25 일괄 발송, 발송 기록, 재발송(BE-12)
