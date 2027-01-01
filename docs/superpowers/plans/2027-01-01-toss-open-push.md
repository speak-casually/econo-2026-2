# 토스 선물 개봉 푸시: 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 그룹의 선물이 열리면 알림에 동의한 멤버에게 토스 푸시를 한 번 보낸다.

**Architecture:** DB가 보낼 사람을 고르고 먼저 기록한다. 1분마다 도는 예약 작업은 보낼 것이 있을 때만 `send-open-push`를 부른다. 화면은 토스 동의창을 띄운 뒤 일회용 코드를 `toss-push-subscribe`에 보낸다.

**Tech Stack:** Supabase(pg_cron, pg_net, pgTAP), Deno Edge Functions, React 19, vitest

**Spec:** `docs/superpowers/specs/2027-01-01-toss-open-push-design.md`

## Global Constraints

- PR base는 `toss/main`. `develop`, `main`에는 합치지 않는다.
- 발송 코드 `eveday-gift-open`. 이동 화면 변수는 `groupId`.
- 웹 빌드의 동작과 `send-open-notifications`는 바꾸지 않는다.

## Review Focus

1. 개봉 뒤에 켜거나 들어온 사람: 그 회차의 푸시를 받지 않는다 → Task 1
2. 예약 작업이 겹쳐 돈다: 한 사람에게 두 번 가지 않는다 → Task 1
3. 다른 계정의 코드로 구독한다: 거절한다 → Task 2
4. 토스가 HTTP 200으로 실패를 준다: `failed`로 남는다 → Task 2
5. 구독 여부를 읽지 못한다: 그룹 화면과 마이 화면은 그대로 열린다 → Task 3

### Task 1: DB

**Files:** Create `migrations/20270103000000_toss_open_push.sql`, `tests/database/toss_open_push.test.sql` · Modify `frontend/src/lib/database.types.ts`

**Produces:** `toss_push_subscriptions (user_id, anon_key, agreed_at)`, `toss_push_logs (round_id, user_id, status, error, message_id, updated_at)`, `claim_open_pushes(p_limit int) → (round_id, group_id, user_id, anon_key)`, 예약 작업 `toss-open-push`

- [x] pgTAP: 개봉 전, 1시간 초과, 개봉 뒤 동의·참여, 비멤버, 빈 회차 제외. 두 번째 호출은 빈 결과. 미룬 개봉일은 새 시각에. 클라이언트 권한
- [x] 마이그레이션, 전체 DB 테스트 통과, 커밋

### Task 2: 함수

**Files:** Modify `_shared/toss.ts`, `_shared/toss_test.ts`, `toss-login/index.ts` · Create `toss-push-subscribe/index.ts`, `send-open-push/index.ts`

**Produces:** `tossFetch(): typeof fetch`, `sendTossMessage(anonKey, templateSetCode, context, post) → { ok: true; messageId: string | null } | { ok: false; error: string }`, `ownsAnonKey(email, anonKey): Promise<boolean>`

- [x] 테스트: 성공, 업무 오류, 도달 실패, 연결 실패, 다른 계정의 키
- [x] 구현, `deno check`, `deno test`, 커밋

### Task 3: 화면과 배포 문서

**Files:** Create `features/notify/tossPush.ts`, `tossPush.test.ts`, `PushBanner.tsx` · Modify `lib/toss.ts`, `notify.ts`, `ContactBanner.tsx`, `GroupHomePage.tsx`, `MyPage.tsx`, `ProfileFields.tsx`, `docs/ops/toss.md`

**Produces:** `fetchPush(userId): Promise<boolean | null>` (null은 숨김), `useTurnOnPush(onDone)`, `turnOffPush(userId)`

- [x] 테스트: 켜짐·꺼짐·미지원, 거절하면 구독하지 않음, 배너는 준비 중에만
- [x] 구현, lint·typecheck·test·웹 빌드·토스 빌드, 커밋
