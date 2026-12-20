# FE-02 로그인·인증 상태

- 주차: 1주차 (11/26) · 우선순위: P0 · 화면: ① · 계획: F2
- 근거: 요구사항 4.1절, 기술 3절·4.4절
- 선행: FE-01, BE-01, BE-04 · 이 작업을 쓰는 작업: 로그인이 필요한 모든 화면

## 목적

카카오로 로그인한다. 카카오 로그인 직후 알림용 토큰을 서버에 넘긴다(메시지 동의가 있는 사용자만 저장된다). 로그인 실패, 정보 불러오기 실패, 기다리는 중을 사용자에게 보여 준다.

구글 로그인은 P2로 미뤘다(PR #2 코멘트, 2026-11-27). 여유가 생기면 이 명세에 다시 넣는다.

## 화면과 동작 (①)

- 문구: "시작하기", "모두가 보는 트리에 편지를 걸고, 친구끼리 선물 상자를 주고받아요", 버튼 "카카오로 시작하기". 그 아래 "Eveday가 처음인가요?"를 누르면 서비스 소개 시트가 열린다([FE-04](FE-04-home-tree.md)).
- 약관 동의 문구는 두지 않는다. 필수 동의는 FE-03에서 받는다.
- **카톡 인앱 브라우저**: 카카오 로그인은 인앱에서도 그대로 된다. 상단 배너는 두지 않고, 버튼 아래에 작은 링크 "다른 브라우저로 열기"(`kakaotalk://web/openExternal?url=<지금 주소>`)만 둔다.
- 카카오 로그인은 `talk_message`를 요청하지 않는다(`scopes` 옵션 없음). 카카오 콘솔에서 프로필 사진·카카오계정(이메일)을 필수 동의로 두어, 로그인 때 묻는 항목이 모두 필수가 되게 한다. 선택 항목을 거절한 사용자가 다시 로그인할 때 전부 동의해야만 진행되는 문제를 막기 위해서다([설계](../../docs/superpowers/specs/2026-11-29-notify-channel-design.md)). 메시지 동의는 FE-18의 "권한 허용"으로 따로 받는다.
- 공개(12/21 00:00) 전에도 로그인은 되지만, 관리자가 아니면 프로필 설정에서 "12/21에 열려요"를 본다(FE-03).
- 로그인 후 돌아갈 곳: `/login?returnTo=` 값. 프로필이 없으면 먼저 `/profile/setup`, 이어서 `/contact/setup`(FE-18).
- **로그인 실패·취소**: 카카오에서 취소하거나 오류가 나면 콜백이 `/login?error=1`로 돌려보내고, `role="alert"`로 "카카오 로그인을 마치지 못했어요. 다시 눌러 주세요"를 보여 준다. 로그인 시작 자체가 실패해도 같은 문구를 보여 준다. 콜백은 세션 유무보다 URL의 `error`를 먼저 본다. 이미 로그인된 채 오류가 오면 콜백 화면에서 "카카오 로그인을 마치지 못했어요. 이전 로그인은 그대로예요"와 [계속하기]를 보여 준다.
- **불러오는 중**: 세션·프로필을 확인하는 동안 빈 화면 대신 "불러오는 중…"(`role="status"`)을 보여 준다.
- **불러오기 실패**: 프로필 조회가 실패하면 "정보를 불러오지 못했어요"와 [다시 시도]를 보여 준다. 실패를 "프로필 없음"으로 보지 않는다.

## 인증 상태

- 앱 전체에서 `useAuth()`로 세션, 내 프로필, 불러오기 상태를 쓴다. 카카오 메시지 동의 여부는 FE-18이 `kakao_message_ready()`로 읽는다.
- 카카오 로그인 직후(`SIGNED_IN` 이벤트에 `provider_refresh_token`이 있을 때) `save-kakao-token`을 부른다. 이 호출이 실패해도 로그인은 계속된다. 같은 토큰은 다시 보내지 않는다(localStorage에 토큰 해시만 남긴다). 로그아웃(`SIGNED_OUT`)하면 이 기록을 지운다.
- 가드: `<RequireAuth>`는 비로그인을 `/login?returnTo=<현재 경로>`로, `<RequireProfile>`은 프로필이 없는 사용자를 `/profile/setup`으로 보낸다.

## 사용하는 백엔드

- Supabase Auth(`signInWithOAuth`, provider `kakao`, `scopes: 'talk_message'`, `redirectTo = <origin>/auth/callback`)
- `profiles`(본인 행), `POST /functions/v1/save-kakao-token`(BE-04)

## 만드는 것

- `detectInAppBrowser(ua: string): 'kakaotalk' | 'other' | null` (`KAKAOTALK` / `Instagram`, `FBAN`, `FBAV`, `Line/`, `NAVER(inapp`)
- `kakaoExternalUrl(url: string): string`
- `safeReturnTo(raw: string | null): string`: `/`로 시작하고 제어문자·`\`가 없으며 `new URL(raw, location.origin)`의 origin이 같은 경로만 pathname+search+hash로, 아니면 `/`
- `authErrorFrom({ search, hash }): boolean`: 콜백 URL의 `?error=` 또는 `#error=`
- `useAuth(): { session, profile, loading, error: boolean, refreshProfile() }`. `error`이면 `loading`은 `false`. `refreshProfile()`은 오류를 지우고 다시 읽는다.
- `signInWithKakao(returnTo: string)`, `signOut()`
- `RequireAuth`, `RequireProfile`, `LoginPage`, `AuthCallbackPage`, 불러오는 중·실패를 함께 그리는 공용 화면 1개

## 완료 조건

Vitest:
- [ ] `detectInAppBrowser`: 카톡 UA → `kakaotalk`, 인스타그램 UA → `other`, 사파리 UA → `null`
- [ ] `kakaoExternalUrl("https://a.vercel.app/g/ab12?x=1")` → `kakaotalk://web/openExternal?url=https%3A%2F%2Fa.vercel.app%2Fg%2Fab12%3Fx%3D1`
- [ ] `safeReturnTo`: `/cards/new` → 그대로, `//evil.com`·`/\evil.com`·`/\t/evil.com`·`/\n/evil.com`·`https://evil.com`·`null` → `/`
- [ ] 콜백 오류 판별: `?error=access_denied`, `#error=server_error&error_description=x` → 오류, 정상 콜백 → 오류 아님
- [ ] 프로필 조회 실패 → `loading: false, error: true`, 이어서 `refreshProfile()` 성공 → 프로필이 채워지고 `error: false`

직접 확인:
- [ ] 카카오 로그인 동의 화면에 "카카오톡 메시지 전송"이 없고, 프로필 사진·카카오계정(이메일)이 필수로 보인다. 로그인 후 `session.user.email`이 있다.
- [ ] 메시지 동의를 마친(FE-18) 계정은 다시 로그인해도 `kakao_tokens` 행이 유지되고, 동의가 없는 계정은 행이 생기지 않는다.
- [ ] 카카오 동의 화면에서 취소하면 로그인 화면으로 돌아와 실패 안내가 보인다.
- [ ] **실기기 카톡 인앱**에서 링크를 열어 카카오 로그인까지 마칠 수 있다. 12/25 알림 링크도 인앱에서 로그인된 채 열리는지 스테이징에서 확인한다.
- [ ] 카카오 "연결 끊기" 후 이메일 체크를 풀고 다시 가입해도 가입된다(`auth.users.email`이 비어 있음).

## 범위 밖

- 프로필 설정 화면(FE-03)
- 인스타그램 등 다른 인앱(`other`)의 안내. 실기기에서 카카오 로그인이 막히는 경우에만 추가한다.
