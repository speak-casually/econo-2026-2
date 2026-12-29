# 집 안 카드 구현 계획

**목표:** 공개트리를 없애고 카드를 그룹 안 친구의 집에 건다.

**설계:** [2026-12-29-toss-house-cards-design.md](../specs/2026-12-29-toss-house-cards-design.md) (승인됨)

**방법:** `tree_cards`에 그룹과 집을 더하고, 카드 화면을 집 기준으로 좁힌 뒤, 집 화면에 카드를 걸고, 마지막에 공개트리 코드를 지운다. 한 세션에서 차례로 구현하고 단계마다 테스트하고 커밋한다.

## 지킬 것

- `toss/main`에만 합친다. 마이그레이션은 토스 전용 새 DB에만 적용한다.
- 멤버가 아닌 사람은 카드를 0장 본다. 복주머니 잠금 규칙은 건드리지 않는다.
- 소나무에 최대 8장, 넘으면 랜덤. 목록은 최신순으로 전부.
- 커밋 메시지는 한글, type 접두사는 영어.
- 댓글은 이 브랜치에 넣지 않는다. 다음 브랜치에서 만든다.

## 1. DB

- 만들기: `backend/supabase/migrations/20261229000000_house_cards.sql`, `backend/supabase/tests/database/house_cards.test.sql`
- 고치기: `seed.sql`, `public_tree*.test.sql`, `card_images*.test.sql`, `metrics_admin.test.sql`, `frontend/src/lib/database.types.ts`
- 정한 이름: 열 `group_id`, `house_id`. 유일 제약 `(group_id, house_id, user_id)`. `random_tree_cards` 삭제.
- 확인: `supabase test db`

## 2. 카드 API와 화면

- `features/tree/api.ts`: `TreeCard`에 `groupId`, `houseId`. `fetchHouseCards(groupId, houseId)`, `fetchMyCards(userId)`, `fetchMyCardAt(userId, house)`, `createCard(userId, house, input)`, `type House = { groupId, houseId }`
- 새 카드 주소: `/groups/:groupId/members/:userId/cards/new`. 카드 보기와 수정은 `/cards/:id`, `/cards/:id/edit` 그대로.
- 카드 보기: 넘기기는 같은 집만, 넘길 때 방문 기록을 쌓지 않음, 공유 버튼 삭제, 좌우 버튼 44px.

## 3. 집 화면

- 만들기: `features/tree/houseTree.ts`(자리와 랜덤 고르기), `features/tree/HouseCards.tsx`(소나무의 카드, 목록), 각각 테스트
- `keepHung(shown, cards)`: 걸려 있던 카드는 자리를 지키고, 빈자리만 남은 카드에서 랜덤으로 채운다.
- 카드를 못 불러와도 집과 복주머니는 나온다.

## 4. 홈, 탭, 마이

- `/`는 로그인 전이면 `/login`, 아니면 `/groups`와 같게. 하단 탭은 그룹과 마이.
- 마이의 내 카드는 목록. 첫 방문 기록은 마을에서 남긴다.

## 5. 정리

- 지우기: `HomePage`, `CardListPage`, `TreeScene`, `tree.ts`의 공개트리 부분, 카드 넛지, 쓰지 않는 CSS와 그림.
- 문구: 시작하기, 소개, 안내, 개봉 화면에서 공개트리 이야기를 집 이야기로.

## 놓치기 쉬운 것

- 집 주소의 사용자가 그 그룹에 없을 때 카드 쓰기 화면이 안내하고 멈추는지
- 카드가 삭제된 뒤 넘기기가 끊기지 않는지
- 카드 9장째부터 8장만 걸리고 목록에는 전부 나오는지
- 카드를 건 뒤 집으로 돌아왔을 때 새 카드가 바로 보이는지
- 같은 사람이 두 그룹에 있을 때 카드가 섞이지 않는지
