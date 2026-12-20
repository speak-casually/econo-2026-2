# 12/21 오전 배포: 개봉 알림 문자·메일 전환

운영 구성은 self-hosted Supabase(서버 `~/econo-2026-2`, 스택 `*_backend`)와 Vercel Production(develop 자동 배포)이다.
순서는 **백업 → 마이그레이션 → 함수 → 프론트**이다. 프론트는 develop 머지로 나가므로 머지는 마지막에 한다.
값(키)은 화면·로그·커밋에 남기지 않는다.

## 0. 조건 (하나라도 아니면 배포하지 않는다)

- QA 필수 1~6 통과 (아래 표에 결과 기록)
- PR `feat/sms-email-notify` → `develop` CI 통과
- 개발용 이메일 로그인 플래그가 브랜치에 없거나 꺼져 있다
- 0순위 강의 동기화(`srvctl status`)가 돌고 있지 않다

## 1. 백업

```bash
~/.local/bin/econo-supabase-backup                      # ~/backups/econo-supabase/*.dump
ls -lt ~/backups/econo-supabase | head -3               # 방금 만든 파일 크기가 이전과 비슷한지
```

## 2. 비밀값

`~/.config/econo-supabase/keys`(편집기로)에 아래가 있는지 확인한다. `SOLAPI_*`, `RESEND_API_KEY`는 이미 넣었다.

```
export MAIL_FROM=noreply@eveday.space
export OTP_DAILY_CAP_SMS=300
export OTP_DAILY_CAP_EMAIL=100
```

`~/econo-2026-2/backend/supabase/config.jsonc`(로컬 전용, 커밋하지 않는다)의 `edge_runtime.secrets`에 아래 4줄을 넣는다.
`SOLAPI_*` 3줄은 이미 있다.

```
"RESEND_API_KEY": "env(RESEND_API_KEY)",
"MAIL_FROM": "env(MAIL_FROM)",
"OTP_DAILY_CAP_SMS": "env(OTP_DAILY_CAP_SMS)",
"OTP_DAILY_CAP_EMAIL": "env(OTP_DAILY_CAP_EMAIL)"
```

## 3. 코드 (운영 작업 폴더를 브랜치로)

- 지금 운영 폴더는 `feat/design-d-snow-evening`(e174a1e)이다.
- 커밋하지 않은 BE-16은 `archive/be-16-kakao-consent`에 보관했다.

```bash
cd ~/econo-2026-2
cp backend/supabase/config.jsonc /tmp/config.jsonc.prod             # 로컬 설정 보관
git checkout -- backend/supabase/functions                          # BE-16 수정 되돌림(보관 브랜치에 있음)
rm -rf backend/supabase/functions/connect-kakao-message backend/supabase/functions/_shared/kakao-tokens.ts
git stash push backend/supabase/config.jsonc
git fetch origin && git checkout feat/sms-email-notify
git stash pop                                                        # 충돌하면 멈추고 /tmp 사본과 비교
git status --short                                                   # config.jsonc 하나만 M이어야 한다
```

## 4. 마이그레이션

```bash
cd ~/econo-2026-2/backend && . ~/.config/econo-supabase/keys
supabase migration up            # "Applying migration 20261220002100_contact_verify.sql" 하나만 나와야 한다
```

## 5. 함수 (스택 재시작, API 약 1분 중단)

```bash
supabase stop && supabase start -x vector,logflare,postgres-meta,studio,mailpit --network-id econo-supabase-net
```

`stop`에 다른 옵션을 붙이지 않는다. 데이터는 남는다.

**확인**
- edge 컨테이너 env 이름에 `SOLAPI_*`, `RESEND_API_KEY`, `MAIL_FROM`, `OTP_*`가 있다. 값은 출력하지 않는다.
- Vault 2행, cron `25 3 25 12 *`.
- Cron과 같은 `net.http_post`를 부르면 `409 not_open_yet`이 온다.
- `notification_logs` 0행.

## 6. 프론트

PR을 develop에 머지한다. Vercel Production이 develop으로 다시 빌드된다(2~3분). 그 뒤 운영 폴더를 develop으로 맞춘다.

```bash
cd ~/econo-2026-2 && git fetch origin && git checkout develop && git pull --ff-only
```

내용은 브랜치와 같다. 다시 시작할 필요는 없다.

## 7. 운영 실사용 확인 (배포 직후)

1. eveday.space에 카카오로 로그인한다. 연락처가 없으면 등록 시트가 뜨고, 닫히지 않는다.
2. 내 번호로 인증 문자를 받는다 → 인증 → 등록됨.
3. 마이페이지에 `010-****-xxxx`가 보인다.
4. 카드 걸기, 선물 저장, 그룹 홈이 정상이다.
5. 솔라피 잔액에서 18원이 줄었다.

## 되돌리기

어느 단계에서든 멈추고 아래를 거꾸로 한다.

| 단계 | 되돌리는 방법 |
|---|---|
| 6 프론트 | Vercel에서 직전 Production 배포를 Promote(Instant Rollback). 또는 develop에 revert PR |
| 5 함수 | 운영 폴더를 `e174a1e` + `archive/be-16-kakao-consent`의 BE-16 파일 + `/tmp/config.jsonc.prod`로 되돌리고 스택을 재시작한다 |
| 4 마이그레이션 | `psql`(postgres)로 `backend/supabase/scripts/rollback_contact_verify.sql`을 실행한다. 등록된 연락처·인증 기록은 지워지고 카카오 경로는 그대로 남는다. 안 되면 1번 백업으로 복원한다 |
| 2 비밀값 | 두어도 해가 없다 |

되돌린 뒤 확인:
- Vault 2행, cron 그대로, 409 경로 시험 통과.
- 카카오 경로(`kakao_notify`·`kakao_tokens`)가 남아 있다. 12/25는 기존 경로로 나간다.

## 12/21~12/24 매일 보고

[runbook 발송 전 점검](runbook.md#발송-전-점검-문자메일)의 등록 현황 SQL과 솔라피 잔액을 보고한다.
12/24 저녁과 12/25 12:20에는 공인 IP를 확인한다.

## QA 결과 (12/20 밤)

| # | 항목 | 결과 |
|---|---|---|
| 1 | 새 계정: 프로필 생성 직후 등록 시트, 인증 전 닫히지 않음 | 통과. 계정을 지우고 카카오로 다시 가입해 확인(22:33) |
| 2 | 문자만 / 이메일만 / 둘 다 → 각각 등록됨 | 통과. 세 상태 모두 시트·배너 없음, 마이페이지에 등록된 것만 표시, 마지막 하나는 삭제 버튼 없음 |
| 3 | 틀린 코드·만료·재발급 상한 | 통과. 화면: 틀린 코드 → "맞지 않아요" → 정상 코드 인증, 만료 → "만료됐어요" → 다시 받기. API: 계정 하루 상한 `429 rate_limited_user`, 채널 전역 상한 `429 daily_cap_reached`, 같은 대상 10분 3회는 pgTAP. 상한에 걸리면 "관리자에게 문의" 문구와 [나중에 하기](상한에 걸린 사람만) |
| 4 | open_at을 지금으로 → 등록 채널로 개봉 알림 수신, 다시 부르면 sent: 0 | 통과. 1차 `sent 2`: 문자(솔라피 `M4V20261220224450QG2J9GFSD1LIK2I`)·메일(Resend `01a293b2-b1fe-746f-8102-784b2fde0fcb`) 수신 확인. 2차 `sent 0`. 팀원 연락처(큐에이1)는 sent로 표시해 제외 |
| 5 | 일부러 실패시킨 1건만 retry_failed로 재발송 | 통과. 메일 키를 틀리게 해 `all` → 문자 sent·메일 failed(`401 API key is invalid`). 키 복구 후 `retry_failed` → 메일만 재발송(시도 2), 문자는 시도 1 그대로. 다시 부르면 `sent 0`. 수신 확인 |
| 6 | 회귀: 카드 걸기, 선물 저장, 그룹 홈, 개봉 화면 | 통과. 카드 저장 후 시트 재등장 없음, 그룹 생성·선물(편지+사진) 저장, 마을·내 집·멤버 목록, 개봉 화면 편지·답장 저장, 개봉 후 시트 없음·마이페이지 변경 버튼 없음 |
| - | 메일 스팸함 여부 (Gmail, 네이버) | 네이버: 받은편지함(인증 메일·개봉 메일). Gmail: 인증 메일 수신은 됐으나 받은편지함/스팸함 여부는 보고 없음 |

QA 중 바꾼 것: 계정 하루 상한 5→8회, 운영 메일 전역 상한 100(Resend 무료 한도), 하루 상한 문구 "관리자에게 문의"와 [나중에 하기], 개봉 후 마이페이지 문구 "알려드렸어요".
