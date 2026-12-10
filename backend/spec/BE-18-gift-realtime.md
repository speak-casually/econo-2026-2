# BE-18 그룹 광장 실시간·트리 꾸미기

- 주차: 3주차 이후 · 우선순위: P0
- 근거: 그룹 광장 기획(같은 비공개 그룹 멤버는 같은 광장을 보고, 상자가 쌓이는 것을 실시간으로 본다)
- 선행: BE-17 · 이 작업을 쓰는 작업: FE-20

## 목적

그룹 홈의 광장에 상자가 놓이거나 바뀌면 그 그룹의 다른 멤버 화면에도 바로 나타나게 한다.

## 동작 규칙

- `gift_boxes`를 Supabase Realtime 발행(`supabase_realtime`)에 넣는다. 받는 쪽 권한으로 RLS를 거쳐 보내므로 같은 그룹 멤버만 그 그룹의 상자 변화를 받는다.
- `gift_box_contents`(속)는 발행하지 않는다.
- `spot_x`·`spot_y`(BE-17)는 받는 사람 집이 아니라 **그룹 광장 가운데 트리 아래 영역**(크기 고정)에 대한 비율이다. 열과 검사는 그대로다.
- 지우기 이벤트는 필터를 걸 수 없다. 그룹 필터를 건 구독에는 오지 않고, 필터 없는 구독에는 RLS 없이 기본키(`id`)만 실려 온다. 그래서 화면은 구독하지 않는다. 지워진 상자는 다음 추가·수정 이벤트나 화면 복귀 때 다시 읽으며 사라진다.

## 트리 꾸미기 저장

- `group_trees(id, group_id, user_id, star, ornaments, updated_at)`: 멤버마다 그룹별 트리 하나(`(group_id, user_id)` 유일). 같은 그룹 멤버가 읽고(RLS), 쓰기는 `save_group_tree`만. `supabase_realtime`에 발행한다.
  - 기본키는 따로 둔 `id`다. DELETE 이벤트는 그룹 필터 구독에는 오지 않지만 필터 없는 구독자에게는 RLS 없이 기본키를 실어 가므로, 그룹·사람이 기본키면 멤버십이 샌다.
  - `group_members`를 가리켜 그룹을 나가거나 그룹·계정이 지워지면 함께 지워진다.
- `save_group_tree(p_group_id, p_tree)`: 본인 행을 덮어쓴다. 입력 `{ star: string|null, ornaments: [{ id: string, x: 0~1, y: 0~1 }] }`, 장식은 30개까지, 별·장식 id는 `^[a-z0-9-]{1,40}$`(프론트 카탈로그 id 모양, 빈 문자열·공백 거절).
- 에러: `not_authenticated`, `not_member`, `tree_locked`(`now() >= open_at`), `invalid_tree`(형식·범위·키 위반, 모르는 키 포함), `rate_limited`(트리 저장 분당 10회, 선물 저장과 따로 셈).

```ts
await supabase.rpc('save_group_tree', { p_group_id: groupId, p_tree: { star: 'gold', ornaments: [{ id: 'o1', x: 0.2, y: 0.8 }] } })
```

## 인터페이스

```sql
alter publication supabase_realtime add table public.gift_boxes;
```

```ts
supabase.channel(`plaza:${groupId}`)
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gift_boxes', filter: `group_id=eq.${groupId}` }, …)
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'gift_boxes', filter: `group_id=eq.${groupId}` }, …)
```

## 완료 조건

`backend/supabase/tests/database/gift_realtime.test.sql`:
- [x] `gift_boxes`는 발행되고 `gift_box_contents`는 발행되지 않는다.

`backend/supabase/tests/database/group_trees.test.sql`:
- [x] 멤버 저장·같은 그룹 읽기·다른 그룹 0행, 직접 쓰기 `42501`, `invalid_tree` 표(긴 id·빈 별·공백 별·모르는 키·허용 밖 글자 포함), 권한은 SELECT만(TRUNCATE 거절), 트리 저장 10회 뒤에도 `place_gift` 가능, 재저장 한 행, 멤버를 빼면 트리 삭제, 기본키가 `id`, `tree_locked`, 발행 확인.

직접 확인:
- [ ] 같은 그룹 두 계정을 띄워 한쪽이 선물을 놓으면 다른 쪽 광장에 새로 고침 없이 나타난다.
- [ ] 다른 그룹 계정에는 이벤트가 오지 않는다.

## 범위 밖

- 광장 화면(FE-20)
