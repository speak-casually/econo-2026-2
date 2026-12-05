# FE-06 카드 보기·좋아요·신고·작성자 프로필

- 주차: 1주차 (11/29) · 우선순위: P0 · 화면: ③, ③-1 · 계획: F6
- 근거: 요구사항 5.3·5.5절
- 선행: FE-05, BE-03 · 이 작업을 쓰는 작업: FE-13

## 목적

카드 한 장을 읽고, 좋아요를 누르고, 신고하고, 다음 사람의 카드로 넘어간다.

## 화면과 동작 (③, `/cards/:id`, 비로그인 가능)

- 상단 닫기(✕) → 홈.
- 카드를 탭하면 뒤집혀 편지가 보인다. 안내 "탭하면 뒤집혀 편지가 보여요".
- ‹ › 버튼: 정해진 카드 순서(덱)를 앞뒤로 넘긴다. 양 끝에서는 반대쪽 끝으로 넘어간다.
  - 카드 목록(FE-13)에서 연 카드는 목록에 불러온 순서가 덱이다.
  - 그 밖에는 처음 누를 때 덱을 만든다. 지금 카드를 맨 앞에 두고 `random_tree_cards(50)` 결과를 잇는다. 카드가 그보다 많으면 이 덱 안에서만 돈다.
  - 덱은 history state(`{ deck }`)에 실어 다음 카드로 넘긴다. 그래서 ‹는 방금 본 카드로 돌아간다.
  - 다른 카드가 없으면 "아직 다른 카드가 없어요".
- 작성자 줄: 아이콘·닉네임(누르면 ③-1 작성자 프로필), "♥ {개수}" 좋아요 버튼, "신고" 버튼.
- 좋아요: 비로그인이면 로그인으로. 로그인이면 누를 때마다 켜고 끈다. 숫자는 바로 ±1 하고, 실패하면 되돌린다. 다른 탭에서 이미 눌렀거나 취소해서 바뀐 행이 없으면(`23505`, 지운 행 0개) 숫자만 되돌리고 버튼 상태는 그대로 둔다. 내 좋아요 조회가 실패해도 버튼은 쓸 수 있다. 내 카드에도 누를 수 있다.
- 신고: 비로그인이면 로그인으로. 로그인 상태를 확인하는 동안은 버튼을 비활성으로 둔다. 누르면 버튼 아래에 **사유 목록**(기획 11/27)과 [취소]가 열리고, 사유를 누르면 바로 보낸다: "욕설·비하", "성적인 내용", "광고·홍보", "개인정보 노출", "기타"(목록은 디자이너·PM 확인). 성공 "신고했어요", 이미 신고했으면 "이미 신고했어요", `rate_limited`면 "잠시 후 다시 시도해 주세요", `target_not_found`(그새 지워진 대상)면 "카드를 찾을 수 없어요" / "프로필을 찾을 수 없어요". 내 카드에는 "신고" 버튼을, 내 프로필 시트에는 "프로필 신고" 버튼을 숨긴다.
- 좋아요는 `react_deadline_at`(`AppConfig.reactDeadlineAt`, 12/31 23:59)까지. 이후에는 버튼을 비활성으로 두고 개수와 "좋아요는 마감됐어요" 안내를 보여준다. 화면을 연 채 마감을 넘기면 다음에 누를 때 같은 안내를 띄우고 비활성으로 바꾼다. `app_config`를 못 읽으면 버튼은 그대로 두고 서버(RLS)가 막는다.
- **내 카드**일 때: "수정하기" 버튼(`/cards/{id}/edit`), "삭제" 버튼, 그리고 좋아요를 누른 사람 목록(아이콘·닉네임).
- 카드가 없거나 숨긴 카드면(작성자 아님) "카드를 찾을 수 없어요"와 홈 버튼.

## 작성자 프로필 (③-1)

- 아래에서 올라오는 시트. 큰 프로필 사진, 닉네임, "공개 트리에 카드 1장을 걸었어요", "프로필 신고" 버튼.

## 사용하는 백엔드

- `tree_cards` + `profiles`, `card_likes` insert/delete/select, `reports` insert, `random_tree_cards(50)` (BE-03)

## 만드는 것 (`api.ts`에 추가)

- `fetchMyLike(cardId, userId): Promise<boolean>`
- `likeCard(cardId): Promise<boolean>`(`23505`면 `false`), `unlikeCard(cardId, userId): Promise<boolean>`(지운 행이 없으면 `false`)
- `fetchLikers(cardId): Promise<{ nickname; avatarPath }[]>` (작성자만 결과가 나온다)
- `REPORT_REASONS`(BE-03 `reason` 값 `abuse`·`sexual`·`spam`·`privacy`·`other`와 표시 문구)
- `report(targetType: 'card' | 'profile', targetId, reason): Promise<'ok' | 'already' | 'missing' | 'rate_limited'>` (`23505` → `already`, `target_not_found` → `missing`, `rate_limited` → `rate_limited`)
- `fetchRandomCardIds(limit): Promise<string[]>` (`random_tree_cards(limit)`의 id만)
- `card.ts`에는 덱 함수를 둔다. `Deck = { ids, index }`, `deckFrom(randomIds, currentId)`(지금 카드를 맨 앞에), `stepDeck(deck, 1 | -1)`(양 끝에서 반대쪽으로), `isDeck(value)`(history state 검사)

## 완료 조건

- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과

직접 확인:
- [ ] 두 계정으로 서로 좋아요·취소·신고가 되고, 다시 신고하면 "이미 신고했어요".
- [ ] 작성자만 좋아요 누른 사람 목록을 본다.
- [ ] SQL로 숨긴 카드는 다른 계정에서 "카드를 찾을 수 없어요", 작성자에게는 보인다.
- [ ] ›로 덱을 끝까지 넘기면 처음 카드로 돌아오고, ‹는 방금 본 카드로 돌아간다. 목록에서 연 카드는 목록 순서대로 넘어간다.

## 범위 밖

- 카드 목록(FE-13)
