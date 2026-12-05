# BE-12 12/25 개봉 알림 발송 (카톡·이메일)

- 주차: 3주차 (12/7, 12/10 리허설) · 우선순위: P0
- 근거: 요구사항 10절, 기술 4.4절
- 선행: BE-04, BE-16 · 이 작업을 쓰는 작업: BE-14

## 목적

12/25 12:25에 알림 받을 곳을 고른 사용자에게 1통씩 보낸다. 카카오톡을 고른 사람은 카톡 "나에게 보내기", 이메일을 고른 사람은 메일이다. 실패한 사람에게만 다시 보낼 수 있다.

## 동작 규칙

- 대상과 채널: `user_settings.notify_channel = 'kakao'`이고 `kakao_tokens` 행이 있는 사람은 카톡, `notify_channel = 'email'`인 사람은 `notify_email`로 메일. `notify_channel`이 `null`인 사람은 대상이 아니다(FE-16 배너로 보완). 그룹 수, 받은 선물 유무와 상관없이 1인 1통.
- 이미 `sent`로 기록된 사람에게는 다시 보내지 않는다. 몇 번을 실행해도 1인 1통이다.
- `mode = "all"`: 아직 `sent`가 아닌 대상 전부. `mode = "retry_failed"`: 채널과 상관없이 `failed`인 사람만. 다시 보낼 때는 그 시점의 `notify_channel`로 보낸다. `mode = "purge"`: 토큰 삭제(아래).
- 개봉 시각 전에는 `409 not_open_yet`으로 거부한다. 리허설은 스테이징의 `app_config.open_at`을 옮겨서 한다.
- 카톡: 토큰 복호화 → 갱신(새 refresh token이 오면 저장) → 발송.
- 이메일: 메일 발송 서비스(예: Resend) API로 보낸다. 제목은 구현자 재량, 본문은 카톡과 같은 문구에 홈 링크(`SITE_URL`). **미결정(12/7까지 도메인 구매 또는 Gmail SMTP 중 결정, 열린 항목)**: 발송 서비스(무료 한도로 예상 인원을 감당하는지 포함)와 발신 도메인(아직 도메인이 없다). 정하면 함수 secret(API 키, 발신 주소) 이름도 이 명세에 적는다([설계 미해결](../../docs/superpowers/specs/2026-11-29-notify-channel-design.md#미해결)).
- 사람마다 결과를 `notification_logs`에 `channel`, `sent` 또는 `failed`(에러 원문. `failed`는 카카오·메일 API가 오류를 돌려준 경우만이다. API가 받은 뒤 반송되는 메일은 `sent`로 남는다), 시도 횟수와 함께 기록한다. 한 사람의 실패가 다른 사람 발송을 막지 않는다.
- 동시에 5명씩 보낸다.
- 보내기 전에 동시 발송 수(5명)씩 `sending`으로 잡고(`claim_notifications`), 그 묶음을 다 보내면 다음 묶음을 잡는다. 빈 묶음이 오면 끝난다. 토큰·멤버 조회는 잡기 전에 끝낸다. 실행이 중간에 죽으면 그 순간 보내던 사람(최대 5명)만 `sending`으로 남는다. 아직 보내지 않은 사람은 잡히지 않은 채라 같은 모드로 다시 부르면 잡힌다.
- 메시지: 본문 200자 이내. 그룹 멤버면 "🎁 크리스마스 선물이 열렸어요", 아니면 "🎄 트리에 불이 켜졌어요"(기획 11/27). 링크는 `SITE_URL`(홈).
- **토큰 삭제 (기획 11/27)**: `mode = "purge"`는 `kakao_tokens`를 모두 지운다. 12/25 발송과 재발송이 끝나면 운영자가 부른다. `notification_logs`는 남긴다.
- 호출 권한: `Authorization: Bearer <service_role key>`만 허용한다. 사용자 JWT는 거부한다.
- Cron `25 3 25 12 *`(UTC, 12/25 12:25 KST)이 pg_net으로 이 함수를 `{"mode":"all"}`로 부른다. service_role 키는 Supabase Vault에 두고 Cron SQL에서 읽는다.

## 인터페이스

```sql
public.notification_logs(user_id uuid pk → auth.users on delete cascade, channel text /* 'kakao' | 'email' */,
                         status text /* 'sending' | 'sent' | 'failed' */,
                         error text null, attempts int, updated_at timestamptz)  -- RLS 켬, 정책 없음
public.notification_targets() returns table (user_id uuid, channel text, email text)  -- 대상과 채널. postgres·service_role만
public.claim_notifications(p_mode text, p_limit int default 100, p_before timestamptz default now()) returns setof uuid  -- postgres·service_role만
cron job 'open-notifications': '25 3 25 12 *'
```

**`POST /functions/v1/send-open-notifications`**
- 본문 `{ "mode": "all" | "retry_failed" | "purge" }`
- `200 { "sent": int, "failed": int, "skipped": int }` (`purge`는 `200 { "deleted": int }`)
- `401 { "error": "unauthorized" }`, `409 { "error": "not_open_yet" }`

## 완료 조건

- [ ] pgTAP `notification_targets.test.sql`: `notify_channel`이 `null`인 사람은 빠진다. `'kakao'`인데 토큰이 없는 사람도 빠진다. `'email'`인 사람은 `notify_email`과 함께 `email` 채널로 나온다.
- [ ] 사용자 JWT로 부르면 `401`. 개봉 시각 전에는 `409`.
- [ ] pgTAP: `claim_notifications`는 `p_limit`명까지만 잡고, `p_before` 뒤에 `failed`가 된 사람은 다시 잡지 않는다.
- [ ] 토큰 조회가 실패하면 아무도 `sending`으로 잡히지 않는다.
- [ ] 12/10 스테이징 리허설: 카카오톡을 고른 팀원에게는 카톡, 이메일을 고른 팀원에게는 메일이 도착한다(두 채널 모두 1명 이상). 같은 함수를 한 번 더 부르면 `sent: 0`. 발송 소요 시간과 호출 수를 `docs/ops/week3-rehearsal.md`에 기록한다.
- [ ] 한 명의 토큰을 일부러 망가뜨리면 그 사람만 `failed`가 되고, `retry_failed`로 그 사람만 다시 시도된다. 이메일 발송 실패도 같은 방식으로 다시 시도된다.
- [ ] 그룹 멤버와 비멤버가 서로 다른 문구를 받는다.
- [ ] `purge` 후 `kakao_tokens`는 0행이고 `notification_logs`는 그대로다.

## 범위 밖

- 알림 대체 수단(캘린더 추가, 홈 안내 배너, FE-16)
- 이메일 소유 확인(하지 않기로 결정. 오타 난 주소로는 메일이 가지 않는다)
