# BE-02 개봉 전 잠금: 그룹·선물 테이블과 읽기 권한

- 주차: 1주차 (11/28) · 우선순위: P0 (위험 확인) · 계획: B2
- 근거: 요구사항 2절(실패 조건)·6.5절·7.2절, 기술 4.2절
- 선행: BE-01 · 이 작업을 쓰는 작업: BE-06~BE-11, FE-09~FE-11

## 목적

"12/25 12:25 전에는 받는 사람도 선물 속을 못 본다"가 이 서비스에서 가장 깨지면 안 되는 규칙이다. 쓰기 기능을 만들기 전에 테이블과 읽기 규칙부터 만들어 테스트로 증명한다.

## 동작 규칙

- 그룹, 멤버, 선물 겉은 **같은 그룹 멤버만** 본다. 비로그인과 그룹 밖 사람은 0행.
- **마니또 상자의 겉**은 개봉 시각 전까지 보낸 사람과 받는 사람만 본다. 모두 마니또 그룹은 참여와 상자 넣기가 한 트랜잭션이라, 다른 멤버가 겉을 보면 멤버 목록과 맞춰 누가 넣었는지 알 수 있다. 같은 이유로 클라이언트는 겉의 `created_at`을 읽지 못한다(열 권한). `gift_boxes`에 열을 더하면 `grant select (열)`도 더해야 클라이언트가 읽는다. `backend/supabase/migrations/20261210001350_sender_privacy.sql`, 테스트 `sender_privacy.test.sql`.
- **멤버 시각도 읽지 못한다.** 마니또 받는 사람은 추첨 뒤 겉의 면 그림을 보고, 그 파일의 업로드 시각은 공개 버킷이라 누구나 읽는다. 모두 마니또 그룹은 그림을 올린 바로 뒤에 참여하므로 `group_members.joined_at`, `groups.created_at`(만든 사람의 참여), `profiles.created_at`(초대 링크로 가입하자마자 참여한 사람)과 맞추면 보낸 사람이 드러난다. 그래서 세 테이블은 열 권한으로 이 열과 `xmin`·`ctid`, 그리고 맨 먼저 참여한 사람을 알려 주는 `groups.created_by`를 클라이언트에 주지 않는다. 멤버 목록은 `user_id` 순서로 읽는다(정렬하지 않으면 참여 순서로 온다). `backend/supabase/migrations/20261213001700_member_times_hidden.sql`, 테스트 `sender_privacy.test.sql`.
- 선물은 **겉**(`gift_boxes`)과 **속**(`gift_box_contents`) 두 테이블이다. RLS가 행 단위라서 나눴다. 겉에는 보낸 사람 열이 없다.
- **계정 삭제**(삭제 요청 수동 처리, 정책 §7): 보낸 사람이 지워지면 그 사람이 보낸 상자는 겉까지 사라진다(속이 지워지면 겉도 지우는 트리거). 그룹을 만든 사람이 지워져도 그룹과 다른 멤버는 남고 `created_by`만 비워진다. 멤버가 0명이 된 그룹은 지워진다(초대 코드·이름이 남지 않게). 받는 사람이 지워지면 그 사람에게 온 상자도 겉과 속이 함께 사라진다. `backend/supabase/migrations/20261202000800_account_deletion.sql`, 테스트 `account_deletion.test.sql`.
- 속은 보낸 사람은 언제나 본다. 받는 사람은 `now() >= open_at`일 때만 본다. 그 밖의 사람은 끝까지 못 본다.
- 네 테이블 모두 클라이언트가 직접 쓸 수 없다(쓰기 정책 없음). 쓰기는 BE-06·07·08·11의 RPC로만 한다.
- 제약
  - 그룹 이름 1~20자, 공백(탭·전각 공백 포함)만 불가. 초대 코드 8자, 중복 없음.
  - 겉: `kind`는 `designated` 또는 `manito`. 지정 선물은 받는 사람이 반드시 있다. 마니또는 추첨 전까지 받는 사람이 비어 있다. 스티커 최대 20개.
  - 속: 편지는 없거나 1~1000자(공백·탭·전각 공백만은 불가), 사진 경로 최대 5개(null·빈 문자열 원소 불가), YouTube id는 없거나 `^[A-Za-z0-9_-]{11}$`. 편지·사진·음반 중 하나 이상 있어야 한다.

## 인터페이스

```sql
public.groups(id uuid pk, name text, invite_code text unique, all_manito boolean, created_by uuid, created_at)
public.group_members(group_id uuid, user_id uuid, joined_at timestamptz, pk(group_id, user_id))
public.gift_boxes(id uuid pk, group_id uuid, recipient_id uuid null, kind text, box_color text,
                  ribbon_color text, stickers jsonb, opened_at timestamptz null, created_at)
public.gift_box_contents(box_id uuid pk → gift_boxes on delete cascade, sender_id uuid, letter text null,
                         photo_paths text[], youtube_id text null, updated_at)
public.is_group_member(p_group_id uuid) returns boolean  -- security definer, 정책 재귀 방지. authenticated만 실행
```

마이그레이션: `backend/supabase/migrations/20261125000200_gift_lock.sql`.

## 완료 조건

`backend/supabase/tests/database/gift_lock.test.sql`. 준비: a(보낸 사람), b(받는 사람), c(같은 그룹), d(그룹 밖), a→b 지정 선물 1개.
- [ ] d와 비로그인은 그룹·상자 0행.
- [ ] c는 겉 1행, 속 0행.
- [ ] 개봉 전 b는 속 0행. 개봉 후(`open_at`을 과거로) b는 편지를 읽는다.
- [ ] 개봉 후에도 c는 속 0행.
- [ ] a는 언제나 속 1행.
- [ ] 로그인 사용자가 `gift_boxes`에 직접 insert하면 `42501`.
- [ ] 편지·사진·음반이 모두 없는 속 행은 `23514`.

## 범위 밖

- 그룹 생성·참여(BE-06), 선물 쓰기(BE-07), 개봉 기록(BE-11)
