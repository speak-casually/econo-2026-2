# BE-12 12/25 개봉 알림 발송 (문자·메일)

- 주차: 3주차 (12/7, 12/10 리허설), 12/20 문자·메일로 변경 · 우선순위: P0
- 근거: 요구사항 10절, 기술 4.4절
- 선행: BE-01(연락처 인증) · 이 작업을 쓰는 작업: BE-14

## 목적

12/25 12:25에 인증된 연락처로 개봉을 알린다. 인증된 번호로 문자를 보내고, 인증된 이메일이 있으면 메일도 보낸다. 채널마다 1통이다. 실패한 것에만 다시 보낼 수 있다.

## 동작 규칙

- 대상과 채널:
  - `phone_verified_at`이 있으면 `sms`(솔라피), `email_verified_at`이 있으면 `email`(Resend).
  - 한 사람이 최대 2통을 받는다.
  - 연락처가 없는 사람은 대상이 아니다(FE-16 배너로 보완).
  - 그룹 수, 받은 선물 유무와 상관없다.
- 이미 `sent`로 기록된 (사람, 채널)에는 다시 보내지 않는다. 몇 번을 실행해도 채널마다 1통이다.
- `mode`:
  - `"all"`: 아직 `sent`가 아닌 대상 전부.
  - `"retry_failed"`: `failed`인 것만. 다시 보낼 때는 그 시점의 연락처로 보낸다. 개봉 후에는 바꿀 수 없으므로 같은 값이다.
- 개봉 시각 전에는 `409 not_open_yet`으로 거부한다.
- 결과는 (사람, 채널)마다 `notification_logs`에 남긴다: `sent`(공급자 `provider_message_id`) 또는 `failed`(에러 원문), 시도 횟수.
  - `failed`는 공급자 API가 오류를 돌려준 경우만이다.
  - 접수 뒤의 미도달(문자)·반송(메일)은 `sent`로 남는다. 문자 도달 결과는 솔라피 콘솔에서 본다.
  - 한 건의 실패가 다른 발송을 막지 않는다.
- 보내기 전에 동시 발송 수(5건)씩 `sending`으로 잡고(`claim_notifications`), 그 묶음을 다 보내면 다음 묶음을 잡는다. 빈 묶음이 오면 끝난다.
  - 대상·멤버 조회는 잡기 전에 끝낸다.
  - 실행이 중간에 죽으면 그 순간 보내던 것(최대 5건)만 `sending`으로 남는다. 아직 보내지 않은 것은 잡히지 않은 채라 같은 모드로 다시 부르면 잡힌다.
- 문구: 정보성만, 홍보 문구 없음. 그룹 멤버면 "크리스마스 선물이 열렸어요", 아니면 "트리에 불이 켜졌어요"(기획 11/27).
  - 문자: `[Eveday] {문구} https://eveday.space`. 멤버 56바이트, 비멤버 50바이트로 SMS다. 90바이트를 넘으면 보내지 않고 `failed: sms_too_long`.
  - 메일: 제목 `[Eveday] {문구}`, 본문은 문구와 링크(`SITE_URL`). 발신 `MAIL_FROM`(`noreply@eveday.space`, Resend, 도메인 eveday.space, Tokyo).
- 호출 권한: `Authorization: Bearer <service_role key>`만 허용한다. 사용자 JWT는 거부한다.
- Cron `25 3 25 12 *`(UTC, 12/25 12:25 KST)이 pg_net으로 이 함수를 `{"mode":"all"}`로 부른다. 주소와 service_role 키는 Vault(`project_url`, `service_role_key`)에서 읽는다. self-hosted 운영의 `project_url`은 `http://kong:8000`이다.
- 비용과 한도:
  - 문자 1통 18원(솔라피, VAT 별도). 솔라피 허용 IP는 `121.147.20.0/24`.
  - 메일은 Resend 무료 하루 100통·월 3,000통.
  - 12/24 저녁과 12/25 12:20에 공인 IP·잔액·메일 대상 수를 확인한다([runbook](../../docs/ops/runbook.md#발송-전-점검-문자메일)).
- 카카오 경로(`purge` 모드, 토큰 갱신·memo 발송)는 지웠다. `kakao_notify`·`kakao_tokens`는 12/25 이후 마이그레이션으로 지운다.

## 인터페이스

```sql
public.notification_logs(user_id uuid → auth.users on delete cascade, channel text /* 'sms' | 'email' */,
                         status text /* 'sending' | 'sent' | 'failed' */, error text null, attempts int,
                         provider_message_id text null, updated_at timestamptz,
                         primary key (user_id, channel))  -- RLS 켬, 정책 없음
public.notification_targets() returns table (user_id uuid, channel text, target text)  -- postgres·service_role만
public.claim_notifications(p_mode text, p_limit int default 100, p_before timestamptz default now())
  returns table (user_id uuid, channel text)  -- postgres·service_role만
cron job 'open-notifications': '25 3 25 12 *'
```

**`POST /functions/v1/send-open-notifications`**
- 본문 `{ "mode": "all" | "retry_failed" }`
- `200 { "sent": int, "failed": int, "skipped": int }`
- `401 { "error": "unauthorized" }`, `409 { "error": "not_open_yet" }`

## 완료 조건

- [x] pgTAP `notification_targets.test.sql`:
  - 인증된 연락처마다 1건, 연락처 없음은 빠진다.
  - claim은 (사람, 채널)마다 한 번만 잡는다.
  - `retry_failed`는 `failed`만 잡는다.
  - `p_limit`건까지만 잡고, `p_before` 뒤에 `failed`가 된 것은 다시 잡지 않는다.
  - 클라이언트는 함수·로그 모두 `42501`.
- [x] Deno `logic_test.ts`:
  - 문구 바이트(56/50)를 확인한다.
  - 솔라피·Resend 접수 실패는 원문과 함께 `failed`가 된다(던지지 않는다).
  - 연락처가 없으면 `no_contact`.
- [x] Deno `index_test.ts`:
  - 사용자 JWT는 `401`, 개봉 전은 `409`.
  - 대상 조회가 실패하면 아무것도 `sending`으로 잡지 않는다.
- [x] 12/20 QA(qa.eveday.space, `docs/ops/deploy-sms-email-notify.md`):
  - 등록 채널로 문자·메일을 받았고, 다시 부르면 `sent: 0`.
  - 메일 키를 틀리게 해서 메일만 `failed` → 키 복구 후 `retry_failed`로 메일만 재발송.
- [ ] 운영 배포 후 Cron과 같은 `net.http_post`가 `409 not_open_yet`(실제 발송 없음).

## 범위 밖

- 알림 대체 수단(홈 안내 배너, FE-16)
- 문자 도달·메일 반송 결과를 DB에 남기기(공급자 콘솔에서 본다)
