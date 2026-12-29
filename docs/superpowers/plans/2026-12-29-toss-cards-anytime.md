# 카드와 댓글을 언제나, 카드는 하루 한 장: 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 카드·댓글·좋아요의 마감을 없애고, 같은 집에 하루 한 장씩 새 카드를 걸 수 있게 한다.

**Architecture:** 하루 한 장은 `tree_cards`의 고유 인덱스가 지킨다. 화면은 최신 카드 40장과 내 가장 최근 카드 하나를 받아 버튼을 정하고, 목록은 커서로 더 받는다.

**Tech Stack:** Supabase(RLS, pgTAP), React 19, vitest

**Spec:** `docs/superpowers/specs/2026-12-29-toss-cards-anytime-design.md`

## Global Constraints

- PR base는 `toss/main`. `develop`, `main`에는 합치지 않는다.
- 하루는 한국 시각 0시에 바뀐다. 한 번에 40장씩 받는다.
- `app_config`의 `tree_deadline_at`, `react_deadline_at` 열은 남긴다. 선물 답장(`OpenPage`)과 지표가 쓴다.

## Review Focus

1. 화면을 켜 둔 채 0시가 지난다: 버튼은 집을 다시 그릴 때 새 날로 계산한다 → Task 2
2. 관리자가 숨긴 오늘 카드: 목록에는 없지만 오늘 건 것으로 친다 → Task 2
3. 60장까지 내린 뒤 카드를 보고 돌아온다: 목록이 40장으로 줄지 않는다 → Task 3
4. 같은 시각에 걸린 카드가 40장 경계에 걸린다: 빠지거나 두 번 나오지 않는다 → Task 3
5. 더 받기가 실패한다: 받은 카드는 남고 버튼으로 다시 시도한다 → Task 3

### Task 1: DB

**Files:** Create `backend/supabase/migrations/20261231000000_cards_anytime.sql`, `backend/supabase/tests/database/cards_anytime.test.sql` · Modify `house_cards`, `card_comments`, `card_images`, `public_tree`, `public_tree_guards` 테스트의 마감 기대값

**Produces:** 고유 인덱스 `tree_cards_one_per_house_day (group_id, house_id, user_id, KST 날짜)`, 목록 인덱스 `(group_id, house_id, created_at desc, id)`

- [x] 실패하는 테스트: 두 마감이 모두 지난 상태에서 걸기·수정·그림 올리기·좋아요·댓글·댓글 좋아요가 된다. 같은 날 두 장은 `23505`, 어제 카드가 있으면 허용, KST 0시 직전과 직후는 다른 날, 지운 뒤 다시 걸기 허용, 그룹 밖 사람은 `42501`
- [x] 마이그레이션 작성, 전체 pgTAP 통과, 커밋

### Task 2: 마감 없는 화면과 오늘 카드

**Files:** Modify `features/tree/api.ts`, `card.ts`, `Comments.tsx`, `pages/CardEditorPage.tsx`, `CardViewPage.tsx`, `GroupHomePage.tsx`

**Produces:**
- `type MyLatest = { id: string; createdAt: Date } | null`
- `fetchMyCardToday(userId: string, place: CardPlace): Promise<string | null>`
- `todaysCard(latest: MyLatest, now: Date): string | null` (`card.ts`)
- `SAVE_FAILURE_MESSAGE.duplicate = '오늘은 이미 카드를 걸었어요. 내일 또 걸 수 있어요'`

- [x] 실패하는 테스트: 어제 건 집은 `카드 걸기`, 오늘 건 집은 `오늘 건 카드`, 숨긴 오늘 카드도 `오늘 건 카드`, 옛 마감이 지나도 `카드 걸기`
- [x] 구현, 통과, 커밋

### Task 3: 40장씩 받기

**Files:** Modify `features/tree/api.ts`, `HouseCards.tsx`, `pages/CardViewPage.tsx`

**Produces:**
- `HouseCards = { cards: TreeCard[]; total: number; mine: MyLatest; next: { at: string; id: string } | null }`
- `fetchHouseCards(place: CardPlace, userId: string): Promise<HouseCards>`: 첫 장을 받고, 이미 내려 받은 뒤쪽 카드와 이어지면 붙인다
- `loadMoreCards(place: CardPlace, userId: string): Promise<void>`: 동시에 불러도 한 번만 받는다
- `deckCards(place: CardPlace, userId: string, after?: string[]): Promise<TreeCard[]>`: `after`의 카드로 끝나면 다음 40장을 받아 돌려준다

- [x] 실패하는 테스트: 커서로 다음 장을 붙인다, 겹치는 카드는 한 번만, 다시 받아도 뒤쪽이 남는다, 이어지지 않으면 첫 장만, 새 카드·삭제가 전체 수에 반영된다
- [x] 구현, 통과, 커밋

### Task 4: 확인

- [x] tsc, oxlint, vitest, 웹·토스 빌드, 전체 pgTAP
- [x] 로컬 브라우저: 카드 100장이 넘는 집을 390x844와 1280x860에서 열고, 끝까지 내리기, 마지막 카드에서 다음, 걸기와 버튼 바뀜
