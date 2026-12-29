# 운영 매뉴얼 (BE-14)

> 토스 버전(`toss/main`)에는 맞지 않는다. 개봉일은 그룹장이 정하고 추첨은 자동이라 `run_draw`와 `draw_undo.sql`이 없다. [토스 버전 설계](../superpowers/specs/2026-12-29-toss-group-open-date-design.md)를 본다.

명세: [BE-14](../../backend/spec/BE-14-ops-scripts.md) · 환경과 키 위치: [environments.md](environments.md) · 스크립트: `backend/supabase/scripts/`

## 일정표

| 시각 (KST) | 할 일 | 담당 |
|---|---|---|
| 12/20 | 운영 DB 정리(테스트 데이터 전부 삭제) → 첫 카드 준비 | BE |
| 12/21부터 매일 10:00·22:00 | 신고 확인·처리 | 신고 당번 |
| 12/24 23:59 직후 | 백업 → 추첨(실행 1명 + 확인 1명) → 결과 확인. **12/25 01:00까지** (자동 실행 없음) | BE + 1명 |
| 12/21~12/24 매일 | 연락처 등록 현황(문자/이메일/미등록)과 솔라피 잔액 보고 ([발송 전 점검](#발송-전-점검-문자메일)) | BE |
| 12/24 저녁, 12/25 12:20 | 공인 IP가 솔라피 허용 대역 안인지 확인, 예상 비용·잔액·메일 한도 확인 | BE |
| 12/25 12:25 | 알림 발송 결과 확인 → 실패자 재발송. 카카오 열(`kakao_notify`)·`kakao_tokens` 삭제는 12/25 이후 마이그레이션으로 | BE |
| 2027-01-31 | 전체 파기 → 프로젝트 삭제 | BE |

## 준비

```bash
# 레포 루트에서(아래 경로는 모두 루트 기준). 프로젝트 ref는 environments.md (스테이징 zuelutgquumulkzmyady)
export REF=<project-ref>
export SUPABASE_URL=https://$REF.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=<대시보드 Settings > API의 service_role key>   # 셸 기록에 남기지 않는다
```

- SQL은 대시보드 SQL 편집기(postgres 권한)에서 실행한다. 추첨·관리자 함수가 거기서만 불린다.
- **Vault 시크릿 두 개가 있어야 12/25 12:25 Cron이 동작한다** (BE-12). 없으면 Cron이 조용히 실패한다. 12/24 전에 확인한다.
  ```sql
  select name from vault.decrypted_secrets where name in ('project_url', 'service_role_key');  -- 2행이어야 한다
  -- 없으면 (값은 대시보드에서 복사, 이 SQL을 저장소에 남기지 않는다)
  select vault.create_secret('https://<ref>.supabase.co', 'project_url');
  select vault.create_secret('<service_role key>', 'service_role_key');
  select jobname, schedule from cron.job where jobname = 'open-notifications';  -- 25 3 25 12 *
  ```
- **운영 환경에서 `--yes`, `rehearsal_set_times.sql`, `draw_undo.sql`은 대상 프로젝트를 두 번 확인하고 실행한다.** `purge.ts --yes`와 리허설 시각 변경은 되돌릴 수 없거나 서비스에 바로 영향을 준다.

## 12/20 운영 DB 정리

테스트 데이터를 지운다. 같은 스크립트를 1/31 파기에도 쓴다([아래](#131-전체-파기)).

```bash
# 1) 먼저 개수만 본다 (아무것도 지우지 않는다)
deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY --allow-net backend/supabase/scripts/purge.ts
# 2) 개수와 target URL이 운영 프로젝트가 맞는지 확인한 뒤
deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY --allow-net backend/supabase/scripts/purge.ts --yes
```

```sql
-- 확인: 모두 0
select (select count(*) from auth.users) users, (select count(*) from public.groups) grps,
       (select count(*) from storage.objects where bucket_id in ('avatars','gift-photos','card-images')) files;
```

사용자를 지우면 외래 키 cascade로 나머지 데이터가 지워지고, 멤버가 0명이 된 그룹은 트리거로 지워진다. `storage.objects`를 SQL로 지우지 않는 이유: 파일이 스토리지에 남거나 막힐 수 있어서다. 관리자 계정도 함께 지워진다. 첫 카드를 준비하기 전에 관리자가 앱에 다시 로그인해 계정을 만든 뒤, SQL 편집기에서 관리자 권한을 다시 준다(공개 전이라 관리자가 아니면 프로필도 못 만든다):
```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '<관리자 이메일>';
```
권한은 다음 로그인(토큰 갱신)부터 적용된다. 로그아웃 후 다시 로그인하고 첫 카드를 건다.

## 신고 확인·처리 (12/21부터 10:00·22:00)

BE-13 함수. 예시는 `backend/supabase/scripts/reports.sql`.

```sql
select * from public.admin_list_reports();                      -- 신고 많은 순. hidden = 이미 처리됨
select public.admin_set_card_hidden('<card uuid>', true);       -- 카드 숨김 (false면 해제)
select public.admin_reset_profile('<user uuid>');               -- 닉네임 '숨김 사용자', 사진 경로 비움 (파일은 안 지운다)
select * from public.admin_group_status();                      -- 그룹 현황
select * from public.admin_metrics();                           -- 지표
```

선물 신고는 숨김 수단이 없다(속은 받은 사람만 본다). 사진 파일까지 지워야 하면 아래 계정 삭제의 파일 삭제 명령을 쓴다.

## 12/24 23:59 이후 백업 → 추첨 → 확인

마감(`deadline_at`) 전에는 `run_draw()`가 `draw_before_deadline`으로 거부한다. 12/25 01:00까지 끝낸다.

**1. 백업** (레포 루트에서. 원격 DB 비밀번호는 STAGING_DB_PASSWORD 등 팀 금고에 있다)

```bash
export SUPABASE_DB_PASSWORD=<db password>
backend/supabase/scripts/backup.sh $REF      # -> backend/backups/<시각>/schema.sql, data.sql
```
`backend/backups/`는 gitignore다. 데이터에 auth.users와 암호화된 카카오 토큰이 들어 있으므로 저장소 밖으로 공유하지 않는다.

**2. 추첨** (실행 1명이 SQL 편집기에서, 확인 1명이 화면을 같이 본다)

```sql
-- 실행 1: 결과를 같이 확인할 수 있게 그대로 실행한다. 한 트랜잭션이고, 이미 추첨된 그룹은 건너뛴다.
select * from public.run_draw();      -- group_id, assigned, undelivered
```

**3. 확인** (확인 1명이 직접 실행하고 화면을 본다)

```sql
-- 모든 그룹에 draws 행이 있다 (0이어야 한다)
select count(*) from public.groups g where not exists (select 1 from public.draws d where d.group_id = g.id);
-- 마니또 상자 수 = 배정 + 미전달 (불일치 그룹이 없어야 한다)
select d.group_id, cardinality(d.assigned_box_ids) + cardinality(d.undelivered_box_ids) as drawn,
       (select count(*) from public.gift_boxes b where b.group_id = d.group_id and b.kind = 'manito') as manito
  from public.draws d
 where cardinality(d.assigned_box_ids) + cardinality(d.undelivered_box_ids)
       <> (select count(*) from public.gift_boxes b where b.group_id = d.group_id and b.kind = 'manito');
-- 미전달 상자가 있는 그룹 (안내 대상)
select group_id, cardinality(undelivered_box_ids) from public.draws where cardinality(undelivered_box_ids) > 0;
-- 자기 자신에게 배정된 마니또는 없다 (0이어야 한다)
select count(*) from public.gift_boxes b join public.gift_box_contents c on c.box_id = b.id
 where b.kind = 'manito' and b.recipient_id = c.sender_id;
```

시드는 `select group_id, seed from public.draws;` 로 남아 있다. 같은 시드로 다시 추첨하면 같은 결과가 나온다.

### 추첨 되돌리기 (한 그룹)

잘못 추첨됐을 때만 쓴다. `draws.assigned_box_ids`에 든 상자의 `recipient_id`만 비우고 `draws` 행을 지운다(지정 선물 상자는 건드리지 않는다).

```sql
select seed from public.draws where group_id = '<group uuid>';   -- 지우기 전에 시드를 적어 둔다
```
SQL 편집기에서 `backend/supabase/scripts/draw_undo.sql`을 붙여 넣고 `:group_id`를 `'<group uuid>'`로 바꿔 실행한다(한 트랜잭션).
psql로 할 때는 대시보드 Settings > Database의 연결 문자열을 쓴다:
```bash
psql "<connection string>" -v group_id="'<group uuid>'" -f backend/supabase/scripts/draw_undo.sql
```
스크립트는 다른 그룹이 추첨 전 상태이거나(`other_group_undrawn`) 이미 연 상자가 있으면(`already_opened`) 아무것도 바꾸지 않고 멈춘다. 한 번에 한 그룹만 되돌리고 바로 다시 추첨한다. `run_draw(시드)`는 추첨 기록이 없는 모든 그룹에 같은 시드를 쓰기 때문이다. 다시 추첨한다.
```sql
select * from public.run_draw(<적어 둔 시드>);   -- draws 행이 없는 그룹만 추첨된다
```
시드를 넣어 부르면 추첨이 안 된 그룹도 함께 그 시드로 추첨되므로, 되돌린 그룹 외에 아직 추첨 안 된 그룹이 없는지 먼저 확인한다.

## 발송 전 점검 (문자·메일)

문자는 솔라피, 메일은 Resend(eveday.space, Tokyo)로 나간다. 함수 secret: `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_SENDER`, `RESEND_API_KEY`, `MAIL_FROM`, `OTP_DAILY_CAP_SMS`, `OTP_DAILY_CAP_EMAIL`.

```sql
-- 등록 현황 (매일 보고)
select count(*) filter (where phone_verified_at is not null) as sms,
       count(*) filter (where email_verified_at is not null) as email,
       count(*) filter (where phone_verified_at is null and email_verified_at is null) as unregistered
  from public.user_settings;
-- 12/25 예상 비용: 문자 대상 × 18원(VAT 별도). 메일 대상은 Resend 무료 하루 100통 안이어야 한다
select channel, count(*) from public.notification_targets() group by channel;
```

- **공인 IP (12/24 저녁, 12/25 12:20)**: 서버에서 `curl -s https://api.ipify.org`. 솔라피 허용 IP가 `121.147.20.0/24`라 `121.147.20.`으로 시작해야 한다. 집 회선(KT)은 고정 IP가 아니다.
  - 대역 밖이면 솔라피 콘솔 API Key의 허용 IP에 새 IP를 추가한다. 이미 실패한 문자는 `retry_failed`로 다시 보낸다.
  - 네이버 클라우드 ACG(eveday-vpc-default-acg)의 **TCP 22는 `121.147.20.58/32`로만 열려 있다.** IP가 바뀌면 서버에서 VPS로 SSH가 안 되므로 새 IP로 갱신한다(서비스에는 영향 없음). UDP 51820은 `0.0.0.0/0`이라 그대로 둔다.
  - WireGuard는 집이 VPS로 먼저 연결하고(`Endpoint = 223.130.138.91:51820`, `PersistentKeepalive = 25`) VPS는 집 주소를 고정하지 않는다. IP가 바뀌어도 25초 안에 새 주소로 다시 붙는다. 확인: VPS에서 `wg show wg0`의 `latest handshake`가 2분 안쪽.
- **솔라피 잔액**: 콘솔 또는 `GET https://api.solapi.com/cash/v1/balance`. `balance + point`가 문자 대상 × 18보다 커야 한다. 모자라면 발송 전에 충전한다.
- **메일**: 메일 대상이 100명을 넘으면 Resend Pro로 올린다(무료는 하루 100통·월 3,000통, 넘으면 `daily_quota_exceeded`로 failed).

## 12/25 12:25 알림

Cron이 `{"mode":"all"}`로 자동 호출한다(토큰 `Authorization: Bearer <service_role key>`만 허용, 개봉 시각 전에는 `409 not_open_yet`). 인증된 연락처마다 1통(문자, 메일 각각)이고 기록 단위는 `(user_id, channel)`이다.

```sql
-- 발송 결과 (채널별 sent/failed/sending)
select channel, status, count(*) from public.notification_logs group by channel, status;
select user_id, channel, error, attempts from public.notification_logs where status = 'failed';
-- sending으로 남은 사람은 다시 잡히지 않는다(두 번 보내지 않으려는 선택). 받았는지 DB로는 알 수 없다.
--   1) 실행이 중간에 죽었다(시간 제한 등): 그 순간 보내던 사람(최대 5명)이 남는다. 아직 안 보낸 사람은 잡히지 않은 채라
--      "all"을 다시 부르면 보내진다.
--   2) 보낸 뒤 결과 기록이 실패했다: 이미 받았을 가능성이 높다. 함수 로그에 기록 실패 에러가 남는다.
-- 함수 로그(대시보드 Edge Functions > send-open-notifications > Logs)에서 실행이 더 돌고 있지 않은 것을 확인한 뒤,
-- 다시 보내기로 했으면 failed로 돌리고 retry_failed를 부른다. 이미 받은 사람은 두 통을 받는다.
select user_id, channel, attempts, updated_at from public.notification_logs where status = 'sending';
update public.notification_logs set status = 'failed', error = 'stuck_sending'
 where status = 'sending' and updated_at < now() - interval '10 minutes';
```

```bash
# 실패자만 재발송 (몇 번을 불러도 sent인 사람에게는 다시 가지 않는다). 응답 {"sent":n,"failed":n,"skipped":n}
curl -sS -X POST "$SUPABASE_URL/functions/v1/send-open-notifications" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" -H 'Content-Type: application/json' \
  -d '{"mode":"retry_failed"}'

# Cron이 안 돌았거나 중간에 끊겼을 때: 기록이 없거나 failed인 대상 (sent·sending은 빠진다)
curl -sS -X POST "$SUPABASE_URL/functions/v1/send-open-notifications" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" -H 'Content-Type: application/json' \
  -d '{"mode":"all"}'
```
- `failed`는 공급자 API가 오류를 돌려준 것만이다. 접수 뒤 미도달(문자)·반송(메일)은 `sent`로 남는다. 문자 도달 결과는 솔라피 콘솔에서 `provider_message_id`로 본다.
- `purge` 모드는 없어졌다. `kakao_tokens`와 `kakao_notify`는 12/25 이후 마이그레이션으로 지운다.

## 계정 삭제 요청 (정책 §7, 수동 처리)

순서가 중요하다: 파일 먼저, 사용자 나중. 사용자 행이 먼저 지워지면 누구의 파일인지 찾기 어렵다.

```bash
UID_=<삭제할 사용자 uuid>
# 1) 세 버킷의 <uid>/ 아래 파일 이름 확인 (SQL 편집기, 읽기만 한다)
#    select bucket_id, name from storage.objects where bucket_id in ('avatars','gift-photos','card-images') and name like '<uid>/%';
#    토스 버전: 이 사용자의 집에 걸린 친구들의 카드도 함께 지워진다. 그 그림은 친구의 폴더에 남으므로 이름을 따로 적어 두고 card-images에서 함께 지운다.
#    select drawing_path from public.tree_cards where house_id = '<uid>' and drawing_path is not null;
# 2) 버킷마다 Storage API로 삭제. 이름은 1)에서 나온 것을 prefixes에 넣는다
curl -sS -X DELETE "$SUPABASE_URL/storage/v1/object/gift-photos" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" -H 'Content-Type: application/json' \
  -d '{"prefixes":["<uid>/a.webp","<uid>/b.webp"]}'
#    avatars, card-images도 같게 (없는 버킷이나 파일이 없는 버킷은 건너뛴다)
# 3) 사용자 삭제: 프로필·선물·카드·알림 기록 등이 cascade로 지워진다. 멤버가 0명이 된 그룹은 지워진다.
curl -sS -X DELETE "$SUPABASE_URL/auth/v1/admin/users/$UID_" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" -H "apikey: $SUPABASE_SERVICE_ROLE_KEY"
```
```sql
select count(*) from auth.users where id = '<uid>';   -- 0
select count(*) from storage.objects where name like '<uid>/%';   -- 0
```
남은 영향: 이 사용자가 보낸 선물은 겉과 속이 함께 지워지고, 만든 그룹은 남지만 `created_by`가 비워진다. 추첨 전에 지우면 추첨 대상에서 빠진다. 추첨 후에 지우면 그 사람에게 배정된 상자는 `recipient_id` 연쇄 삭제로 겉과 속이 함께 사라진다. 미전달이 되는 것이 아니라 보낸 사람의 선물이 없어지고, 추첨을 되돌려도 돌아오지 않는다. 추첨 후 삭제 요청은 개봉(12/25 12:25) 뒤로 미룰 수 있는지 먼저 요청자에게 묻는다.

## 1/31 전체 파기

```bash
backend/supabase/scripts/backup.sh $REF   # 파기 전 마지막 백업이 필요하면 (보관 여부는 팀이 정한다)
deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY --allow-net backend/supabase/scripts/purge.ts          # 개수 확인
deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY --allow-net backend/supabase/scripts/purge.ts --yes    # 파일 → 사용자 순서로 삭제
```
12/20과 같은 확인 SQL로 모두 0인지 본 뒤, 대시보드 Settings > General > Delete project로 프로젝트를 삭제한다. 로컬 `backend/backups/`와 팀이 보관한 백업도 이 날 함께 지운다.

## 리허설 (12/10, 스테이징 전용)

흐름: 시각 변경 → 선물 놓기 → 마감 → 백업 → 추첨 → 개봉 → 알림. 시각은 `app_config`를 옮겨서 맞춘다.

```sql
-- SQL 편집기에 scripts/rehearsal_set_times.sql 내용을 붙여 넣는다: 마감 +10분, 개봉 +20분, 걸기 마감 +30분
-- 리허설이 끝나면 scripts/restore_times.sql: 12/24 23:59, 12/25 12:25, 12/25 23:59 로 복원
```
소요 시간은 `docs/ops/week3-rehearsal.md`에 기록한다. 12/16~17 복구 리허설은 `backup.sh`가 만든 `schema.sql`, `data.sql`을 로컬 Supabase(`supabase start` 후)에 복원해 카드·그룹·선물 수가 같은지 본다.
