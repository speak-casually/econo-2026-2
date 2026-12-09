# BE-17 선물상자 만들기 6단계 저장

- 주차: 3주차 이후 · 우선순위: P0
- 근거: 선물상자 만들기 6단계 계약(상자 고르기·크기·면 그림·물품·뚜껑·트리 옆 두기)
- 선행: BE-07, BE-08, BE-11 · 이 작업을 쓰는 작업: FE-19

## 목적

6단계 마법사가 만든 상자 전체를 한 번에 저장한다. 크기·면 그림·트리 옆 위치(겉)와 편지지 그림·안 배치(속)를 저장하고, 받는 사람이 개봉할 때 속 값을 돌려준다.

## 동작 규칙

- 기존 열·RPC 시그니처는 그대로고 `GiftBoxInput`에 필드만 더한다. 새 필드는 모두 생략할 수 있다. `update_gift`도 생략하면 기본값으로 덮는다(입력이 상자 전체를 대표한다).
- 1단계 템플릿은 새 열이 없다. 템플릿은 (`box_color`, `ribbon_color`) 묶음이고 리본 없음은 `ribbon_color = 'none'`이다.
- 겉(`gift_boxes`)은 그룹 멤버 누구나, 속(`gift_box_contents`)은 보낸 사람과 개봉 후 받는 사람만 읽는다(BE-02 그대로).

**겉 열** (`gift_boxes`)
- `size_w`·`size_d`·`size_h` `smallint not null`, 기본 150·120·100, 각 80~200.
- `faces jsonb not null default '{}'` 객체. 키는 `front`·`right`·`back`·`left`·`top` 중 일부, 값은 문자열.
- `spot_x`·`spot_y` `real`, 0~1. 그룹 광장에 대한 비율이다([BE-18](BE-18-gift-realtime.md)). 둘 다 null(자동 배치)이거나 둘 다 값. 소수 넷째 자리로 반올림해 저장한다.

**속 열** (`gift_box_contents`)
- `letter_drawing_path text` 비어 있을 수 있다.
- `layout jsonb` 객체 또는 null, 8192바이트 이하(`pg_column_size`). 안의 모양은 서버가 보지 않는다.

**검증** (`place_gift`, `update_gift`, BE-08 입장 상자 공통. 파서는 `_parse_gift_outside`, `_parse_gift_contents`)
- `size`는 `w`·`d`·`h`가 모두 정수 숫자인 객체. 아니면 `invalid_gift_box`. 범위 밖은 `23514`(`3000000000`, `1e400` 같은 아주 큰 값도).
- `faces`가 객체가 아니거나, 키가 면 이름이 아니거나, 값이 문자열이 아니면 `invalid_gift_box`.
- `spot`은 `x`·`y`가 둘 다 숫자인 객체. 하나라도 null이거나 없으면 `invalid_gift_box`. 0~1 밖은 `23514`.
- `faces` 값은 폴더 없는 `<uuid>.png`(소문자 uuid, 정규식 `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$`, 함수 `is_gift_face_path`). 겉은 멤버 누구나 읽으므로 경로에 보낸 사람 id를 넣지 않는다(넣으면 개봉 전에 보낸 사람이 드러난다). 아니면 `invalid_photo_path`.
- `letter_drawing_path`는 `<내 user id>/<파일명>` 한 단계, `..` 금지. 아니면, 문자열이 아니어도 `invalid_photo_path`(사진과 같은 규칙, 같은 함수 `_is_own_flat_path`).
- `layout`이 객체도 null도 아니면 `invalid_gift_box`. 8KB 초과는 `23514`.
- 편지·사진·음반 중 하나 이상(`empty_contents`)은 그대로다. 편지지 그림은 내용으로 세지 않아, 그림만 있으면 `empty_contents`.

**개봉** (`open_gift`): 반환 객체에 `letter_drawing_path`, `layout`(없으면 null)을 더했다.

**저장소**
- `gift-faces`: 공개 버킷, 1MB, `image/png`. 경로는 버킷 최상위 `{uuid}.png`(폴더 없음). uuid라 추측할 수 없고 보낸 사람도 드러내지 않으며, 경로 자체는 멤버만 읽는 `gift_boxes.faces`에만 있다. 올리기는 공개 후·마감 전, 바꾸기·지우기는 마감 전, 모두 본인이 올린 객체(`owner_id = auth.uid()`). 올리기·바꾸기는 경로 형식과 metadata(`image/png`, 1MB 이하, `is_gift_face_metadata`)도 본다. 다른 버킷에서 복사·이동해 온 행은 버킷 제한을 거치지 않기 때문이다(`card-images`와 같은 방식). 업로드 횟수 제한(`limit_uploads`)에 포함된다.
- `gift-photos`: 읽기 정책에 `letter_drawing_path`를 더했다. 편지지 그림도 사진처럼 올린 본인과 개봉 후 받는 사람만 읽는다.
- 정리 스크립트(BE-14 `purge.ts`)는 버킷 전체를 지우므로 편지지 그림은 이미 포함되고, `gift-faces`를 목록에 더했다.

## 인터페이스

```sql
alter table gift_boxes add size_w, size_d, size_h smallint, faces jsonb, spot_x real, spot_y real
alter table gift_box_contents add letter_drawing_path text, layout jsonb
public._parse_gift_outside(p_box jsonb)                    -- 내부용. 클라이언트에 execute 권한 없음
public._is_own_flat_path(p_sender_id uuid, p_path text)    -- 내부용
public.is_gift_face_path(p_path text) returns boolean      -- Storage 정책에서도 쓴다
public.is_gift_face_metadata(p_metadata jsonb) returns boolean
public.open_gift(uuid) returns jsonb                        -- letter_drawing_path, layout 추가
storage bucket 'gift-faces' (public, 1MB, image/png)
```

## 완료 조건

`backend/supabase/tests/database/gift_box_flow.test.sql`:
- [ ] 새 필드를 생략하면 기본값. `update_gift`에서 생략하면 기본값으로 돌아간다.
- [ ] 크기 범위 밖 `23514`(int를 넘는 값 포함), 면 이름·값 형식 오류와 `layout` 비객체는 `invalid_gift_box`, 남의 폴더 경로와 폴더가 있는 면 그림 경로는 `invalid_photo_path`, `spot` 한쪽만 null이면 `invalid_gift_box`. `spot` `1e-50`은 저장된다.
- [ ] 같은 그룹 다른 멤버가 읽는 `faces` 값에 보낸 사람 id가 없다.
- [ ] `open_gift`가 `letter_drawing_path`, `layout`을 돌려준다.
- [ ] `gift-faces` 폴더 경로·남의 `owner_id`·jpeg/5MB metadata 올리기, 비png로 바꾸기, 폴더로 옮기기, 마감 후 올리기 거부. 편지지 그림은 개봉 전 받는 사람과 다른 멤버가 못 읽고, 개봉 후 받는 사람만 읽는다.

## 범위 밖

- 6단계 화면과 CSS 3D 상자(FE-19)
- `layout` 안쪽 모양 검사(프론트가 파싱)
