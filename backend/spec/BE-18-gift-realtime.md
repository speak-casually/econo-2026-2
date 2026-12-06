# BE-18 그룹 광장 실시간

- 주차: 3주차 이후 · 우선순위: P0
- 근거: 그룹 광장 기획(같은 비공개 그룹 멤버는 같은 광장을 보고, 상자가 쌓이는 것을 실시간으로 본다)
- 선행: BE-17 · 이 작업을 쓰는 작업: FE-20

## 목적

그룹 홈의 광장에 상자가 놓이거나 바뀌면 그 그룹의 다른 멤버 화면에도 바로 나타나게 한다.

## 동작 규칙

- `gift_boxes`를 Supabase Realtime 발행(`supabase_realtime`)에 넣는다. 받는 쪽 권한으로 RLS를 거쳐 보내므로 같은 그룹 멤버만 그 그룹의 상자 변화를 받는다.
- `gift_box_contents`(속)는 발행하지 않는다.
- `spot_x`·`spot_y`(BE-17)는 받는 사람 집이 아니라 **그룹 광장**에 대한 비율이다. 열과 검사는 그대로다.
- 지우기 이벤트는 기본 replica identity라 `id`만 담고 필터가 걸리지 않는다. 화면은 지우기 이벤트를 받으면 그룹 상자를 다시 읽는다.

## 인터페이스

```sql
alter publication supabase_realtime add table public.gift_boxes;
```

```ts
supabase.channel(`plaza:${groupId}`)
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gift_boxes', filter: `group_id=eq.${groupId}` }, …)
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'gift_boxes', filter: `group_id=eq.${groupId}` }, …)
  .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'gift_boxes' }, …)
```

## 완료 조건

`backend/supabase/tests/database/gift_realtime.test.sql`:
- [x] `gift_boxes`는 발행되고 `gift_box_contents`는 발행되지 않는다.

직접 확인:
- [ ] 같은 그룹 두 계정을 띄워 한쪽이 선물을 놓으면 다른 쪽 광장에 새로 고침 없이 나타난다.
- [ ] 다른 그룹 계정에는 이벤트가 오지 않는다.

## 범위 밖

- 광장 화면(FE-20)
