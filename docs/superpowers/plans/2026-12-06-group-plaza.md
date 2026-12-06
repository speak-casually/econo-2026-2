# 그룹 광장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 비공개 그룹 홈을 크리스마스 광장으로 바꾸고, 모든 선물상자가 가운데 트리 아래 실시간으로 쌓이며, 집을 누르면 선물 보내기(남의 집) 또는 트리 꾸미기(내 집)를 한다.

**Architecture:** BE-18은 `gift_boxes` 실시간 발행(커밋됨) 위에 `group_trees` 테이블·`save_group_tree` RPC·발행을 더한다. FE-20은 FE-19 위에서 광장(SVG 그림 층 + 집 버튼 + 3D 상자 더미)을 그리고, Supabase Realtime `postgres_changes`로 상자·트리 변화를 받아 다시 읽는다. 순수 계산(집 자리, 쌓기, 더미)은 `plaza.ts`, 트리 꾸미기 모델은 `houseTree.ts`에 둔다.

**Tech Stack:** Postgres/pgTAP(Supabase CLI 3.4), React 19 + react-router + Tailwind 4, Vitest, `@supabase/supabase-js` Realtime.

**Spec:** `docs/superpowers/specs/2026-12-06-group-plaza-design.md` (브랜치 `feat/be-18-gift-realtime`)

**Worktrees:**
- BE: `/home/jin0jjangjjang/econo-2026-2/.claude/worktrees/be-18` (브랜치 `feat/be-18-gift-realtime`, BE-17 위)
- FE: `/home/jin0jjangjjang/econo-2026-2/.claude/worktrees/fe-20` (브랜치 `feat/fe-20-group-plaza`, FE-19 위). FE 브랜치에는 BE-18 마이그레이션이 없으므로 새 테이블·RPC는 `src/lib/pending.ts`의 Pending 타입으로 다룬다(기존 패턴).

## Global Constraints

- 모바일 우선, 기준 폭 375px, Tailwind. 집·버튼 터치 영역 44pt 이상, 키보드로 갈 수 있다.
- 받은 선물 개수를 숫자로(또는 사람별로 비교되게) 보여주지 않는다. 광장 상자 그림 전체에 `role="img"` 하나와 라벨 하나.
- 상자 속·보낸 사람·받는 사람은 광장과 실시간 이벤트에 나오지 않는다. `gift_box_contents`는 발행하지 않는다.
- 시각은 `fetchAppConfig()` 값으로만 판단한다.
- 그룹 최대 30명. 오너먼트 최대 30개, 별 1개. 트리는 `open_at` 전까지 저장 가능.
- 광장 상자는 최근 40개만 3D(`GiftBox3D`), 더 오래된 것은 "선물 더미" 그림 하나. 더미는 상자 수에 따라 커지기만 한다.
- `spot` 0~1은 광장 가운데 트리 아래 영역(크기 고정) 기준.
- 상자 DELETE 이벤트는 구독하지 않는다.
- 움직임 줄이기 설정이면 연출 없이 바로 보인다.
- 새 의존성 금지. 테스트 환경에 DOM·testing-library가 없다: 컴포넌트는 `react-dom/server`의 `renderToStaticMarkup` + `MemoryRouter`로 마크업을 검사하고(기존 `GroupHomePage.test.tsx` 방식), 상호작용 로직은 순수 함수나 일반 함수로 빼서 테스트한다. 커밋 메시지는 영어 type 접두사 + 한국어 제목·본문, 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- 멤버 1명(혼자)인 그룹: 광장에 내 집 하나와 빈 트리 아래, 초대 안내가 그대로 보인다. → Task 5 테스트.
- 멤버 30명: 집 30채가 경계 안, 가운데 트리 영역 밖에 겹치지 않고 놓인다. → Task 2 `houseSlots` 테스트.
- 상자 41개 이상: 3D는 최근 40개, 나머지는 더미 하나, 숫자 없음. → Task 2 `splitPile` 테스트, Task 5 렌더 테스트.
- 화면을 떠나거나 groupId가 바뀌면 이전 채널이 정리되고 중복 구독이 없다. 이벤트가 몰리면 다시 읽기는 한 번. → Task 4 테스트.
- 개봉 후 트리 저장 → `tree_locked` 문구, 모르는 오너먼트 id는 그리지 않음. → Task 1, Task 3 테스트.

---

### Task 1 (BE): `group_trees` 테이블·`save_group_tree` RPC·발행

**Files:**
- Create: `backend/supabase/migrations/20261212001600_group_trees.sql`
- Create: `backend/supabase/tests/database/group_trees.test.sql`
- Modify: `backend/spec/BE-18-gift-realtime.md` (트리 저장 절 추가, 제목 "그룹 광장 실시간·트리 꾸미기"), `backend/spec/README.md` (BE-18 행 제목, 에러 코드 표에 `invalid_tree`·`tree_locked`, 권한 표에 `group_trees`)

**Interfaces:**
- Produces:
  - table `public.group_trees(group_id uuid, user_id uuid, star text null, ornaments jsonb not null default '[]', updated_at timestamptz)`, pk `(group_id, user_id)`, FK cascade(groups, profiles), check `jsonb_typeof(ornaments)='array' and jsonb_array_length(ornaments) <= 30`
  - RLS select: `public.is_group_member(group_id)`. insert/update/delete 정책 없음(쓰기는 RPC만).
  - `public.save_group_tree(p_group_id uuid, p_tree jsonb) returns void`, security definer, authenticated만 실행. 입력 `{ "star": string|null, "ornaments": [{ "id": string, "x": number 0~1, "y": number 0~1 }] }`. upsert 본인 행, `updated_at = now()`.
  - 에러: `not_authenticated`, `not_member`, `tree_locked`(now() >= app_config.open_at), `invalid_tree`(객체 아님, star가 문자열·null 아님, ornaments 배열 아님·31개 이상, 원소 키가 id/x/y 외, id 비문자열·빈 문자열, x·y 비숫자·0~1 밖), rate limit은 `check_rate_limit('save', 10, interval '1 minute')`.
  - `alter publication supabase_realtime add table public.group_trees;`

- [ ] **Step 1: 실패하는 pgTAP 테스트 작성** (`group_trees.test.sql`, 기존 테스트처럼 seed와 겹치지 않는 00… id, `set local role authenticated` + `request.jwt.claims`로 사용자 전환)
  - 멤버가 저장하면 행이 생기고 같은 그룹 다른 멤버가 읽는다; 다른 그룹 사용자는 0행.
  - 비멤버 저장 → `throws_ok(..., 'P0001', 'not_member')`.
  - 직접 insert/update → `42501`.
  - `invalid_tree` 표 구동 루프: `'[]'`, `'{"star":1}'`, `'{"ornaments":{}}'`, 31개 배열, `{"id":"","x":0.5,"y":0.5}`, `{"id":"a","x":1.2,"y":0.5}`, `{"id":"a","x":0.5}`, `{"id":"a","x":0.5,"y":0.5,"z":1}`.
  - 두 번 저장하면 한 행, 마지막 값.
  - `open_at`을 과거로 바꾸면 `tree_locked`.
  - `group_trees`가 `supabase_realtime` 발행에 있다.
- [ ] **Step 2: 실패 확인** — `cd backend && supabase db reset && supabase test db` → `group_trees.test.sql` 실패.
- [ ] **Step 3: 마이그레이션 작성** (위 Interfaces 그대로, 주석은 한국어로 이유만)
- [ ] **Step 4: 통과 확인** — 같은 명령, `Result: PASS`, 기존 파일 포함 전부 통과.
- [ ] **Step 5: 명세 갱신 후 링크 검사** — `python3 .claude/skills/pr-body/check_links.py backend/spec/README.md backend/spec/BE-18-gift-realtime.md` → `broken=0`
- [ ] **Step 6: Commit** — `feat(be): 그룹 트리 꾸미기 저장과 실시간 발행 추가`

---

### Task 2 (FE): 광장 계산 `plaza.ts`

**Files:**
- Create: `frontend/src/features/group/plaza.ts`, `frontend/src/features/group/plaza.test.ts`

**Interfaces:**
- Consumes: `Spot`, `resolveSpots`, `BoxSize` (`features/gift/boxShape.ts`), `BoxLook` (`features/group/home.ts`)
- Produces:
  - `PILE_RECENT = 40`
  - `splitPile<T>(boxes: readonly T[]): { shown: T[]; buried: number }` — 입력은 만든 순서(오래된 것 먼저). `shown`은 마지막 40개, `buried`는 나머지 수.
  - `moundScale(buried: number): number` — 0이면 0, 단조 증가, 상한 1(예: `Math.min(1, Math.sqrt(buried / 900))`보다 작지 않게 커지는 아무 단조 함수).
  - `stackLifts(boxes: readonly { spot: Spot; size: BoxSize }[]): number[]` — 순서대로, 각 상자의 바닥 높이(상자 높이 단위 `size.h`와 같은 단위). 앞선 상자와 바닥 투영이 겹치면(중심 거리 x < (w1+w2)/2·k, y < (d1+d2)/2·k, k는 트리 아래 영역 폭에 맞춘 상수) 겹친 상자들 중 `lift + h`의 최댓값 위에 올린다. 안 겹치면 0.
  - `houseSlots(n: number): Spot[]` — 광장 전체 기준 0~1 좌표 n개(1~30). 모두 경계 안(`x∈[0.08,0.92]`, `y∈[0.06,0.97]`), 가운데 트리 영역(`|x-0.5|<0.2 && |y-0.45|<0.2`) 밖, 서로 중심 거리 ≥ 0.12(30채일 때도). 같은 n이면 같은 결과.

- [ ] **Step 1: 실패하는 테스트**
  - `splitPile` 41개 → `shown.length===40`, `shown[0]`은 입력[1], `buried===1`; 3개 → `buried===0`.
  - `moundScale(0)===0`, `moundScale(10) < moundScale(100) <= 1`, `moundScale(5000)===1`.
  - `stackLifts` 같은 spot 두 상자(h 100) → `[0, 100]`; 멀리 떨어진 두 상자 → `[0, 0]`; 세 번째가 둘 위에 겹치면 둘 중 높은 쪽 위.
  - `houseSlots(n)` n=1,2,8,30: 길이 n, 경계·트리 영역 조건, 최소 거리 조건, 두 번 호출 결과 동일.
- [ ] **Step 2:** `cd frontend && npx vitest run src/features/group/plaza.test.ts` → FAIL(모듈 없음)
- [ ] **Step 3: 구현.** `houseSlots`는 트리 둘레 동심 타원 링(안쪽 링부터 채우고 링마다 고정 각도 간격, 넘치면 다음 링)으로; 30채가 경계 안에 들도록 링 반지름과 개수를 정한다.
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5: Commit** — `feat(fe): 광장 집 자리·상자 쌓기·선물 더미 계산 추가`

---

### Task 3 (FE): 트리 꾸미기 모델·API `houseTree.ts`

**Files:**
- Create: `frontend/src/features/group/houseTree.ts`, `frontend/src/features/group/houseTree.test.ts`
- Modify: `frontend/src/lib/pending.ts` (`PendingTables.group_trees`, `PendingRpcs.save_group_tree`)

**Interfaces:**
- Produces:
  - `type Ornament = { id: string; x: number; y: number }`, `type TreeDecor = { star: string | null; ornaments: Ornament[] }`, `EMPTY_TREE: TreeDecor`
  - `ORNAMENTS: readonly { id: string; label: string }[]` — 8개 예시(`ball-red`, `ball-gold`, `ball-blue`, `bell`, `candy`, `snowflake`, `gingerbread`, `light`). id는 저장되므로 이름 바꾸기 금지(주석).
  - `STARS: readonly { id: string; label: string }[]` — 3개(`star-gold`, `star-silver`, `star-red`).
  - `ORNAMENT_MAX = 30`
  - `parseTree(json: unknown): TreeDecor` — 형식이 틀린 원소는 버리고, x·y는 0~1로 자르고, 30개까지만.
  - `addOrnament(t: TreeDecor, id: string, at: {x:number;y:number}): TreeDecor` — 30개면 그대로 반환.
  - `moveOrnament(t, index, at)`, `removeOrnament(t, index)`, `setStar(t, id | null)`
  - `fetchGroupTrees(groupId: string): Promise<Map<string, TreeDecor>>` — `pendingFrom('group_trees').select('user_id, star, ornaments').eq('group_id', groupId)`. 테이블이 없으면(`PENDING_TABLE_MISSING`) 빈 Map.
  - `saveGroupTree(groupId: string, t: TreeDecor): Promise<void>` — `pendingRpc('save_group_tree', { p_group_id, p_tree })`.
  - `type TreeFailure = 'tree_locked' | 'not_member' | 'invalid_tree' | 'rate_limited' | 'failed'`, `TREE_FAILURE_MESSAGE: Record<TreeFailure,string>` (`tree_locked`: "개봉 시각이 지나 트리를 더 꾸밀 수 없어요", `not_member`: "이 그룹의 멤버가 아니에요", `invalid_tree`: "트리를 다시 꾸며 주세요", `rate_limited`: "잠시 후 다시 시도해 주세요", `failed`: 기존 `SAVE_FAILURE_MESSAGE.failed`), `treeFailure(e: unknown): TreeFailure` (`raisedMessage` 사용)

- [ ] **Step 1: 실패하는 테스트** — `parseTree(null)`→`EMPTY_TREE`; 원소 `{id:1}`·`{id:'a',x:'0'}` 버림; `x:1.4`→`1`; 35개→30개; 모르는 id는 parse는 통과(그리기에서 무시); `addOrnament` 30개에서 변화 없음; `treeFailure({code:'P0001',message:'tree_locked'})==='tree_locked'`, 모르는 메시지→`'failed'`.
- [ ] **Step 2:** `npx vitest run src/features/group/houseTree.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4:** → PASS, `npm run typecheck` 통과
- [ ] **Step 5: Commit** — `feat(fe): 트리 꾸미기 모델과 저장 API 추가`

---

### Task 4 (FE): 실시간 구독 훅 `usePlazaLive`

**Files:**
- Create: `frontend/src/features/group/usePlazaLive.ts`, `frontend/src/features/group/usePlazaLive.test.ts`

**Interfaces:**
- Produces:
  - `startPlazaLive(groupId: string, refresh: () => void, delayMs = 300): () => void` — 구독을 시작하고 정리 함수를 돌려준다(테스트 대상).
  - `usePlazaLive(groupId: string, refresh: () => void, delayMs = 300): void` — `useEffect`로 `startPlazaLive`를 부르고 정리하는 얇은 훅. `refresh`는 `useEffectEvent`로 감싸 groupId만 의존.
  - 채널 `plaza:${groupId}` 하나에 `postgres_changes` INSERT·UPDATE `gift_boxes`(`filter: group_id=eq.${groupId}`)와 `*` `group_trees`(같은 필터). DELETE 구독 없음.
  - 이벤트가 오면 `delayMs` 안의 이벤트를 묶어 `refresh` 한 번.
  - `document.visibilitychange`로 visible이 되면 `refresh` 한 번(지운 상자 반영).
  - 언마운트·groupId 변경 시 `supabase.removeChannel`, 리스너 제거, 대기 타이머 취소.

- [ ] **Step 1: 실패하는 테스트** (`startPlazaLive` 대상. `vi.mock('../../lib/supabase')`로 `channel().on().subscribe()` 체인과 `removeChannel` 가짜, `vi.stubGlobal('document', …)`로 `addEventListener`/`removeEventListener`/`visibilityState` 가짜, fake timers)
  - 이벤트 3개를 100ms 안에 → 300ms 뒤 `refresh` 1회.
  - `on` 호출에 DELETE가 없다, 필터가 `group_id=eq.g1`.
  - 정리 함수 호출 → `removeChannel` 1회, 리스너 제거, 이후 이벤트·대기 타이머에 `refresh` 없음.
  - `startPlazaLive('g1')` 정리 후 `startPlazaLive('g2')` → 채널 이름 `plaza:g2`.
  - `visibilitychange`(visible) → `refresh` 1회.
- [ ] **Step 2:** `npx vitest run src/features/group/usePlazaLive.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4:** → PASS
- [ ] **Step 5: Commit** — `feat(fe): 그룹 광장 실시간 구독 훅 추가`

---

### Task 5 (FE): 광장 화면 `GroupPlaza`와 트리 아래 더미 `PlazaPile`

**Files:**
- Create: `frontend/src/features/group/GroupPlaza.tsx` (광장 전체: 그림 층 + 집 + `PlazaPile`), `frontend/src/features/group/PlazaPile.tsx` (트리 아래 영역: 더미 + 3D 상자 + 선택적으로 끌 수 있는 내 상자), `frontend/src/features/group/HouseTree.tsx` (꾸민 트리 그림, 크기 prop), `frontend/src/features/group/GroupPlaza.test.tsx`
- Modify: `frontend/src/index.css` (광장 색 토큰 필요 시 `--color-plaza-*`)
- Delete: `frontend/src/features/gift/GiftFloor.tsx` (Task 7에서 사용처를 옮긴 뒤 지운다 — 이 Task에서는 남겨 둠)

**Interfaces:**
- Consumes: `houseSlots`, `splitPile`, `moundScale`, `stackLifts` (Task 2), `TreeDecor`, `ORNAMENTS`, `STARS` (Task 3), `GiftBox3D`, `Draggable`, `clampSpot`, `resolveSpots`, `BoxLook`, `Member`
- Produces:
  - `HouseTree({ decor, size }: { decor: TreeDecor; size: number })` — 트리 SVG + 별 + 오너먼트(모르는 id는 그리지 않음). 장식용(aria-hidden).
  - `PlazaPile({ boxes, mine, label }: { boxes: readonly BoxLook[]; mine?: { art: BoxArt; spot: Spot; onMove(s: Spot): void }; label?: string })` — FE-19 `GiftFloor`와 같은 계약(바닥 영역 0~1 = 트리 아래 영역). `splitPile`로 최근 40개만 `GiftBox3D`, `stackLifts`로 위로 올림, `buried>0`이면 `moundScale` 크기의 더미 그림. `boxes` 중 처음 보는 id는 위에서 떨어지는 연출(`motion-safe:`).
  - `GroupPlaza({ group, me, boxes, trees }: { group: Group; me: string; boxes: readonly BoxLook[]; trees: ReadonlyMap<string, TreeDecor> })` — 그림 층(눈 바닥, 소나무 경계 링, 장식: 눈사람·가로등·사탕 지팡이·얼음 연못·노점), 가운데 큰 트리, 그 아래 `PlazaPile`(`label="트리 아래 쌓인 선물 상자들"`), `houseSlots(members.length)` 자리에 집 `Link`(`/groups/:id/members/:userId`, 라벨 "{닉네임}님의 집"/"내 집", 옆에 `HouseTree` 작게). 멤버가 많으면 광장이 세로로 길어진다(가로세로 비 = 멤버 수에 따라).

- [ ] **Step 1: 실패하는 테스트** (`GroupPlaza.test.tsx`, `renderToStaticMarkup` + MemoryRouter, 개수는 마크업에서 `data-testid` 출현 횟수로)
  - 멤버 3명 → 집 링크 3개, 내 것은 이름 "내 집", 나머지 "{닉네임}님의 집", href 확인.
  - 혼자(멤버 1명) → 링크 1개("내 집").
  - 상자 45개 → `GiftBox3D` 렌더 40개(테스트 id `data-testid="plaza-box"`), 더미 요소 1개(`data-testid="plaza-mound"`), 화면 텍스트에 숫자 `45`·`40`·`5`가 없다.
  - 상자 그림 영역은 `getByRole('img', { name: '트리 아래 쌓인 선물 상자들' })` 하나.
  - `HouseTree`가 모르는 오너먼트 id를 그리지 않는다.
- [ ] **Step 2:** `npx vitest run src/features/group/GroupPlaza.test.tsx` → FAIL
- [ ] **Step 3: 구현** (그림은 SVG, 색은 `index.css` 기존 크리스마스 토큰; 특정 게임 그림체를 따라 그리지 않음)
- [ ] **Step 4:** → PASS
- [ ] **Step 5: Commit** — `feat(fe): 크리스마스 광장과 트리 아래 선물 더미 화면 추가`

---

### Task 6 (FE): 그룹 홈을 광장으로

**Files:**
- Modify: `frontend/src/pages/GroupHomePage.tsx` (`loadGroupHome`, `GroupHomeView`), `frontend/src/features/group/home.ts` (`fetchGroupBoxes`), 관련 테스트 `GroupHomePage.test.tsx`, `GroupHomePage.load.test.ts`, `home.test.ts`

**Interfaces:**
- Produces: `fetchGroupBoxes(groupId: string): Promise<BoxLook[]>` — 그룹 모든 `gift_boxes`(받는 사람 조건 없음), `created_at` 오름차순, `fetchReceivedBoxes`와 같은 매핑. `GroupHome`에 `boxes: BoxLook[]`, `trees: Map<string, TreeDecor>` 추가.
- Consumes: `GroupPlaza` (Task 5), `usePlazaLive` (Task 4), `fetchGroupTrees` (Task 3)

- [ ] **Step 1: 실패하는 테스트** — `fetchGroupBoxes`가 `recipient_id` 필터 없이 `group_id`와 `created_at` 정렬로 조회(home.test의 supabase 모의 방식); `GroupHomeView`가 `GroupPlaza`를 렌더하고 기존 D-day 칩, 캘린더, 마니또 버튼, 초대·멤버 목록 버튼이 그대로 있다; (다시 읽기 연결은 Task 8의 두 브라우저 확인으로 검증).
- [ ] **Step 2:** `npx vitest run src/pages src/features/group` → 새 테스트 FAIL
- [ ] **Step 3: 구현** — 기존 멤버 아바타 그리드를 `GroupPlaza`로 교체. 멤버 목록 시트 버튼(F7-04b 최소 경로)은 남긴다. 트리 로드 실패는 빈 트리로(광장을 막지 않음).
- [ ] **Step 4:** → PASS
- [ ] **Step 5: Commit** — `feat(fe): 그룹 홈 메인을 실시간 광장으로 교체`

---

### Task 7 (FE): 집 화면과 트리 꾸미기, 6단계 자리를 광장 기준으로

**Files:**
- Create: `frontend/src/features/group/TreeDecorator.tsx`, `frontend/src/features/group/TreeDecorator.test.tsx`
- Modify: `frontend/src/pages/GroupHomePage.tsx` (`HouseView`, `loadHouse`: 받은 상자 대신 그 사람 트리), `frontend/src/features/gift/steps/PlaceStep.tsx` (`GiftFloor`→`PlazaPile`, 문구), `frontend/src/pages/GiftEditorPage.tsx` (`loadNeighbors`→`fetchGroupBoxes(groupId)`에서 편집 중 상자 제외), `frontend/src/features/gift/GiftForm.tsx`(owner 문구 전달이 바뀌면)
- Delete: `frontend/src/features/gift/GiftFloor.tsx` (사용처가 없어진 뒤)

**Interfaces:**
- Consumes: `HouseTree`, `PlazaPile` (Task 5), `TreeDecor` API (Task 3), `houseAction` (기존), `Draggable` (기존)
- Produces: `TreeDecorator({ groupId, initial, locked, onSaved }: { groupId: string; initial: TreeDecor; locked: boolean; onSaved(t: TreeDecor): void })`
  - 큰 트리 위에 오너먼트 팔레트(8개 버튼)와 별 3개. 팔레트를 누르면 트리 가운데에 추가, `Draggable`로 트리 영역 안에서 끌거나 방향키로 옮김, 고른 오너먼트 "빼기" 버튼. 30개면 팔레트 비활성 + "오너먼트는 30개까지 달 수 있어요". "저장" 버튼(요청 중 비활성) → `saveGroupTree`, 실패면 `TREE_FAILURE_MESSAGE`. `locked`면 보기만 + "개봉 시각이 지나 트리를 더 꾸밀 수 없어요".

- [ ] **Step 1: 실패하는 테스트**
  - `TreeDecorator` 마크업: `initial`에 오너먼트 30개면 팔레트 버튼이 `disabled`이고 "오너먼트는 30개까지 달 수 있어요"; `locked`면 저장 버튼 없이 "개봉 시각이 지나 트리를 더 꾸밀 수 없어요"; 평소엔 팔레트 8개와 별 3개, "저장" 버튼. 추가·이동·빼기 로직은 Task 3 모델 함수로 이미 검증.
  - `HouseView`: 내 집이면 "트리 꾸미기" 버튼, 받은 상자 그림 없음; 남의 집 마감 전 미발송이면 "선물 상자 만들기" 링크, 발송했으면 "이미 선물을 놓았어요 · 수정하기"(기존 `houseAction`).
  - `PlaceStep`: 이웃 상자로 그룹 전체 상자를 받고, 문구 "광장 가운데 트리 아래에 놓여요. 끌어서 놓거나 방향키로 옮겨요."
- [ ] **Step 2:** `npx vitest run src` → 새 테스트 FAIL
- [ ] **Step 3: 구현.** 트리 꾸미기는 집 화면 안에서 펼친다(새 라우트 없음). `locked = now >= openAt`. `GiftFloor` 사용처를 모두 옮긴 뒤 파일 삭제.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test -- --run && npm run build` → 모두 통과(lint는 develop에 있던 `GroupHomePage.tsx` only-export-components 경고 외 없음)
- [ ] **Step 5: Commit** — `feat(fe): 집에서 트리 꾸미기와 선물 보내기, 6단계 자리를 광장 기준으로`

---

### Task 8 (FE): 명세와 실제 동작 확인

**Files:**
- Create: `frontend/spec/FE-20-group-plaza.md` (FE-10 형식, 선행 FE-19·BE-18)
- Modify: `frontend/spec/README.md` (목록 표 행, 라우트 표의 그룹 홈·집 설명), `frontend/spec/FE-09-group-home.md` (본문이 FE-20 광장으로 바뀌었다는 한 줄과 링크)

- [ ] **Step 1: 명세 작성 후 링크 검사** — `python3 .claude/skills/pr-body/check_links.py frontend/spec/README.md frontend/spec/FE-20-group-plaza.md frontend/spec/FE-09-group-home.md` → `broken=0`
- [ ] **Step 2: 로컬 스택 준비** — be-18에서 `cd backend && supabase db reset` (BE-17·18 + seed), fe-20 `frontend/.env`는 메인 체크아웃 것 복사, `npm run dev -- --port 5174 --strictPort`
- [ ] **Step 3: 두 브라우저 확인** — `user@local.test`와 `admin@local.test`(비밀번호 `password123`)로 각각 "로컬 테스트 그룹" 광장을 연다. 한쪽에서 선물 보내기(6단계 끝까지) → 다른 쪽 광장 트리 아래에 새로 고침 없이 상자가 나타남. 내 집 트리 꾸미기 저장 → 다른 쪽 광장의 작은 트리 변경. 결과를 스크린샷으로 남긴다.
- [ ] **Step 4: Commit** — `docs(fe): FE-20 그룹 광장 명세 추가`
