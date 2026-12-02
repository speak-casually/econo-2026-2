# FE-02 로그인·인증 상태·인앱 탈출

- 주차: 1주차 (11/26) · 우선순위: P0 · 화면: ① · 계획: F2
- 근거: 요구사항 4.1절, 기술 3절(인앱 브라우저 탈출)·4.4절
- 선행: FE-01, BE-01, BE-04 · 이 작업을 쓰는 작업: 로그인이 필요한 모든 화면

## 목적

카카오로 로그인하고(기획 11/27: 카카오만, 구글은 P2), 카카오 로그인 직후 알림용 토큰을 서버에 넘긴다.

## 화면과 동작 (①)

- 문구: "시작하기", "로그인하고 트리에 마음을 걸어요", 버튼 "카카오로 시작하기". 하단 "시작하면 서비스 이용약관과 개인정보 처리방침에 동의하게 돼요".
- 카카오 로그인은 `talk_message` 동의를 함께 요청한다(선택 동의). Supabase가 이메일(`account_email`)도 함께 요청하므로 카카오 앱은 비즈 앱이어야 한다(BE-00 기록). 이메일은 선택 동의라 거절해도 가입된다.
- 공개(12/21 00:00) 전에도 로그인은 되지만, 관리자가 아니면 프로필 설정에서 "12/21에 열려요"를 본다(FE-03).
- (P2, 구글 로그인을 넣을 때) 카톡 인앱 브라우저 탈출과 구글 버튼. 구글은 웹뷰 로그인을 막는다(`disallowed_useragent`).
- 로그인 후 돌아갈 곳: `/login?returnTo=` 값. 프로필이 없으면 먼저 `/profile/setup`.

## 인증 상태

- 앱 전체에서 `useAuth()`로 세션, 내 프로필, 카카오 메시지 동의 여부를 쓴다.
- 카카오 로그인 직후(`SIGNED_IN` 이벤트에 `provider_refresh_token`이 있을 때) `save-kakao-token`을 부르고, 응답의 `talk_message`를 `kakaoMessageConsent`에 둔다. 이 호출이 실패해도 로그인은 계속된다.
- 가드: `<RequireAuth>`는 비로그인을 `/login?returnTo=<현재 경로>`로, `<RequireProfile>`은 프로필이 없는 사용자를 `/profile/setup`으로 보낸다.

## 사용하는 백엔드

- Supabase Auth(`signInWithOAuth`, provider `kakao`, `scopes: 'talk_message'`, `redirectTo = <origin>/auth/callback`)
- `profiles`(본인 행), `POST /functions/v1/save-kakao-token`(BE-04)

## 만드는 것

- `safeReturnTo(raw: string | null): string`: `/`로 시작하고 `//`, `/\`로 시작하지 않는 경로만, 아니면 `/`
- `useAuth(): { session, profile, loading, kakaoMessageConsent: boolean | null, refreshProfile() }`
- `signInWithKakao(returnTo: string)`, `signOut()`
- `RequireAuth`, `RequireProfile`, `LoginPage`, `AuthCallbackPage`

## 완료 조건

Vitest:
- [ ] `safeReturnTo`: `/cards/new` → 그대로, `//evil.com`·`/\evil.com`·`https://evil.com`·`null` → `/`

직접 확인:
- [ ] 카카오 로그인 동의 화면에 "카카오톡 메시지 전송(선택)"이 보이고, 로그인 후 `kakao_tokens`에 1행이 생긴다.
- [ ] 카톡 인앱 브라우저에서도 카카오 로그인이 끝까지 된다.
- [ ] 카카오 "연결 끊기" 후 이메일 체크를 풀고 다시 가입해도 가입된다(`auth.users.email`이 비어 있음).

## 범위 밖

- 프로필 설정 화면(FE-03)
