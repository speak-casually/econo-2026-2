# 백엔드 작업별 명세

[요구사항 명세](../../docs/superpowers/specs/2026-11-25-requirements-design.md)(동작)와 [기술 스택](../../docs/superpowers/specs/2026-11-22-tech-stack-design.md)(구현 방식)을 **작업 단위로 나눈 것**이다. 작업 하나 = 파일 하나 = PR 하나가 기본이다. 명세끼리 다르면 [기획 문서](../../docs/planning/README.md)의 `[확정]` > 요구사항 명세 > 작업 명세 순으로 따른다.

## 파일 구성

모든 명세는 같은 순서로 쓴다.

- **머리말**: 주차, 우선순위(P0/P1/P2), 근거 절, 선행 작업, 이 작업을 쓰는 작업
- **목적**: 왜 필요한가
- **동작 규칙**: 지켜야 할 규칙. 숫자와 문구는 정확히
- **인터페이스**: 만드는 테이블·RPC·함수의 이름과 형식. 프론트는 이 이름을 그대로 쓴다
- **완료 조건**: 통과해야 할 테스트. 이게 다 통과해야 끝난 것이다
- **범위 밖**: 이 작업에서 하지 않는 것

## 목록

| ID | 제목 | 주차 | 우선순위 | 선행 |
|---|---|---|---|---|
| [BE-00](BE-00-kakao-manual-check.md) | 카톡 "나에게 보내기" 수동 확인 | 1 (11/25) | P0 위험 확인 | - |
| [BE-01](BE-01-foundation.md) | 기반: 설정 시각, 프로필, 개인 설정, 아바타 | 1 (11/25) | P0 | - |
| [BE-02](BE-02-gift-lock-rls.md) | 개봉 전 잠금 (그룹·선물 테이블과 읽기 권한) | 1 (11/28) | P0 위험 확인 | BE-01 |
| [BE-03](BE-03-public-tree.md) | 공개 트리: 카드·좋아요·신고·금칙어 | 1 (11/27) | P0 | BE-01 |
| [BE-04](BE-04-kakao-token.md) | 카카오 토큰 저장·테스트 발송 | 1 (11/26) | P0 | BE-01 |
| [BE-05](BE-05-staging-deploy.md) | 스테이징 환경·배포 자동화 | 1 (11/26) | P0 | BE-01 |
| [BE-06](BE-06-groups-invite.md) | 그룹 만들기·초대·참여 | 2 (11/30) | P0 | BE-02 |
| [BE-07](BE-07-gift-write.md) | 선물상자 놓기·수정·삭제, 사진 저장소 | 2 (12/1) | P0 | BE-06 |
| [BE-08](BE-08-all-manito-join.md) | 모두 마니또 참여 | 2 (12/2) | P0 | BE-06, BE-07 |
| [BE-09](BE-09-youtube-meta.md) | YouTube 링크 검사 | 2 (12/3) | P1 | BE-01 |
| [BE-10](BE-10-manito-draw.md) | 마니또 추첨 (수동 실행) | 2 (12/4~5) | P0 | BE-07, BE-08 |
| [BE-11](BE-11-open-reply.md) | 개봉과 고마워요 답장 | 3 (12/7) | P0 (답장 P2) | BE-07, BE-10 |
| [BE-12](BE-12-open-notifications.md) | 12/25 개봉 알림 발송 (카톡·이메일) | 3 (12/7) | P0 | BE-04, BE-16 |
| [BE-13](BE-13-metrics-admin.md) | 지표와 관리자 기능 | 3 (12/8) | P0 지표 / P1 관리 | BE-03, BE-10, BE-11 |
| [BE-14](BE-14-ops-scripts.md) | 운영 스크립트 (백업·리허설·정리·파기) | 3 (12/9) | P0 | BE-10, BE-12, BE-13 |
| [BE-15](BE-15-card-images.md) | 직접 그리기 이미지 저장소 | 3 이후 | P1 | BE-03 |
| [BE-16](BE-16-kakao-message-consent.md) | 카카오 메시지 동의 연결 | 2 (11/30) | P0 | BE-01, BE-04 |
| [BE-17](BE-17-gift-box-flow.md) | 선물상자 만들기 6단계 저장 | 3 이후 | P0 | BE-07, BE-08, BE-11 |
| [BE-18](BE-18-inquiry-chat.md) | 문의하기 채팅 | 운영 (12/22) | P1 | BE-01, BE-03 |

1주차 작업(BE-00~05)의 단계별 실행 순서는 [1주차 계획](../../docs/superpowers/plans/2026-11-25-week1-foundation-public-tree.md)에 있다(B0~B5와 같은 작업).

## 공통 규칙

- Supabase 프로젝트는 `backend/supabase/`에 있다. Supabase CLI 명령은 `backend/`에서 실행한다. 명세의 파일 경로는 레포 루트 기준이다.
- 모든 시각은 KST로 정하고 `timestamptz`로 저장한다. 마감·개봉·걸기 마감 시각은 `public.app_config` 한 행에서만 읽는다. 코드에 날짜를 직접 쓰지 않는다.
- 모든 public 테이블은 RLS를 켠다. 클라이언트가 직접 쓰면 안 되는 테이블은 쓰기 정책을 만들지 않고, `security definer` RPC로만 쓴다.
- `security definer` 함수는 `set search_path = ''`를 두고 이름을 스키마까지 적는다. 첫 줄에서 `auth.uid()`가 null이면 `not_authenticated`를 낸다(anon 허용 함수 제외).
- 글자 수는 `char_length`(코드 포인트). 공백만 있는 문자열은 `x ~ '[^[:space:]　]'`로 막는다(`btrim`은 탭·전각 공백을 못 지운다).
- **공개 전 잠금**: 쓰기를 허용하는 정책과 RPC는 `public.is_service_open()`(공개 시각이 지났거나 관리자)을 함께 확인한다(기술 4.1). 관리자는 12/19~20에 시험·첫 카드 준비를 한다.
- **쓰기 횟수 제한**: 카드·선물 저장과 신고는 `public.check_rate_limit()`을 거친다(기술 4.9).
- 테스트는 pgTAP(`backend/supabase/tests/database/*.test.sql`)과 Deno(`backend/supabase/functions/**/*_test.ts`). 사용자 흉내 방법은 1주차 계획의 "pgTAP 테스트 규칙"을 따른다.
- 관리자: `auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'`(`public.is_admin()`).

## 에러 코드 (프론트와의 약속)

RPC는 규칙 위반 시 `raise exception '<코드>'`(errcode `P0001`)를 낸다. 프론트는 `error.message`로 구분해 아래 문구를 보여준다. 문구가 비어 있는 코드는 사용자에게 보이지 않는 경우다.

| 코드 | 언제 | 사용자 문구 |
|---|---|---|
| `not_authenticated` | 로그인 없이 호출 | (로그인 화면으로 이동) |
| `service_not_open` | 공개(12/21 00:00) 전에 일반 사용자가 가입·쓰기 RPC 호출 | "12/21에 열려요" |
| `rate_limited` | 카드·선물 저장 분당 10회, 신고 하루 20회, 문의 시간당 30회 초과. 사진 업로드는 Storage가 메시지를 가려 `500`, `message: "database error, code: P0001"`로 온다 | "잠시 후 다시 시도해 주세요" |
| `profile_exists` | 프로필을 두 번 만듦 | (무시하고 진행) |
| `profile_required` | 프로필 없이 알림 받을 곳 저장 | (로그인 후 프로필 설정으로 이동) |
| `kakao_not_ready` | 메시지 동의 없이 카카오톡을 받을 곳으로 저장 | "카카오톡 메시지 권한을 먼저 허용해 주세요" |
| `invalid_email` | 알림 받을 이메일 형식이 틀림 | "이메일 주소를 확인해 주세요" |
| `deadline_passed` | 마감 후 그룹 생성·참여, 선물 쓰기. 개봉 후 알림 받을 곳 변경 | "마감됐어요". 그룹 만들기는 "그룹 만들기가 마감됐어요", 참여는 "참여가 마감됐어요"(F5-03·F6-05) |
| `no_open_date` | (토스 버전) 개봉일을 정하지 않은 그룹에 선물 놓기 | "아직 개봉일이 정해지지 않았어요" |
| `not_leader` | (토스 버전) 그룹장이 아닌 멤버가 개봉일을 정함 | "그룹장만 개봉일을 정할 수 있어요" |
| `invalid_open_date` | (토스 버전) 개봉일이 10분 뒤에서 365일 안을 벗어남 | "지금부터 10분 뒤에서 1년 안으로 골라 주세요" |
| `open_date_too_soon` | (토스 버전) 개봉일을 앞당길 때 지금부터 24시간보다 적게 남음 | "앞당길 때는 친구들이 준비할 수 있게 24시간 넘게 남겨 주세요" |
| `already_opened` | (토스 버전) 날짜를 바꾸려는 회차가 이미 개봉했거나 최신 회차가 아님 | "방금 선물이 열렸어요. 다음 개봉일은 닫고 다시 정해 주세요" |
| `invite_not_found` | 없는 초대 코드 | "초대 링크를 찾을 수 없어요" |
| `group_full` | 정원 100명 초과 | "가득 찼어요" |
| `manito_box_required` | 모두 마니또 그룹에 상자 없이 참여 | "마니또 선물을 먼저 만들어 주세요" |
| `not_member` | 그룹 멤버가 아님 | "이 그룹의 멤버가 아니에요" |
| `invalid_recipient` | 자기 자신 또는 다른 그룹 사람에게 지정 선물 | "받을 수 없는 사람이에요" |
| `already_sent` | 같은 사람에게 지정 선물 2개, 또는 마니또 2개 | "이미 선물을 놓았어요" |
| `empty_contents` | 편지·사진·음반 모두 없음 | "편지, 사진, 음반 중 하나는 넣어 주세요" |
| `invalid_photo_path` | 본인 폴더가 아닌 사진·면 그림·편지지 그림 경로, 문자열이 아닌 경로 | "사진을 다시 올려 주세요" |
| `invalid_gift_box` | 상자(`GiftBoxInput`)가 객체가 아니거나 색·리본·스티커·크기·면·위치·배치 형식이 틀림 | "상자를 다시 꾸며 주세요" |
| `not_sender` | 남의 선물 수정·삭제 | "내가 보낸 선물만 고칠 수 있어요" |
| `manito_box_locked` | 모두 마니또 그룹의 마니또 선물 삭제 | "이 그룹의 마니또 선물은 지울 수 없어요" |
| `not_recipient` | 내가 받지 않은 상자 열기·신고(없는 상자 포함) | "내 선물이 아니에요" |
| `not_opened_yet` | 개봉 시각 전에 열기·선물 신고. (토스 버전) 아직 열리지 않은 회차가 있는데 다음 개봉일을 정함 | "12/25 12:25에 열 수 있어요". 개봉일은 "아직 열리지 않은 개봉일이 있어요. 잠시 후 다시 확인해 주세요" |
| `banned_word` | 공개 카드 금칙어 | "쓸 수 없는 단어가 있어요" |
| `target_not_found` | 없는 카드·프로필 신고 | "이미 사라진 대상이에요" |
| `invalid_body` | 문의 메시지가 앞뒤 공백을 지우고 1~1000자가 아니거나 공백만 있음 | "메시지를 1~1000자로 적어 주세요" |
| `nickname_reserved` | 닉네임을 "숨김 사용자"로 정함(관리자 초기화 표시라 예약) | "쓸 수 없는 닉네임이에요" |
| `invalid_hidden` | 관리자 카드 숨김에 true/false가 아닌 값 | (관리자 전용) |
| `draw_before_deadline` | 마감 전 추첨 실행 | (관리자 전용) |
| `forbidden` | 관리자 전용 기능을 일반 사용자가 호출 | (관리자 전용) |

Postgres 기본 코드: `23505`(중복, 예: 카드 두 장·좋아요 두 번·신고 두 번·답장 두 번), `42501`(권한·RLS 거부, 예: 걸기 마감 후 카드, 공개 전 카드·좋아요·신고, 반응 마감 후 좋아요, 마감 후 닉네임 수정), `23514`(글자 수 등 제약 위반).

## 클라이언트가 직접 읽는 테이블

RPC를 거치지 않고 `supabase.from(...)`이나 `supabase.storage`로 바로 읽는 대상이다. 컬럼 이름과 타입은 각 명세의 「인터페이스」와 `supabase gen types`를 본다. 이 표는 **누구에게 어떤 행이 보이는지**만 모은다. 규칙의 원본은 근거 명세와 [기술 문서 4.2절](../../docs/superpowers/specs/2026-11-22-tech-stack-design.md)이다.

**RLS로 막힌 읽기는 에러가 아니라 0행이다.** 행이 없을 수 있는 조회는 `.single()` 대신 `.maybeSingle()`을 쓴다. 예를 들어 개봉 전 받는 사람이 선물 속을 조회하면 에러 없이 빈 결과가 온다.

**열 권한으로 막힌 열은 0행이 아니라 `42501` 에러다.** `gift_boxes.created_at`, `group_members.joined_at`, `groups.created_at`, `profiles.created_at`(그리고 세 테이블과 `gift_boxes`의 `xmin`·`ctid`)은 `select`·`order`·필터에 쓸 수 없다. 공개 버킷 `gift-faces` 그림의 업로드 시각은 누구나 읽으므로, 이 시각들과 맞춰 보면 개봉 전 마니또 받는 사람이 보낸 사람을 짚는다(모두 마니또 그룹은 그림을 올린 바로 뒤에 참여한다). 순서가 필요하면 `user_id`·`id`처럼 시각과 무관한 열로 정렬한다. 정렬하지 않으면 행이 참여 순서로 온다.

| 대상 | 누가 읽나 | 시각 조건 | 클라이언트 직접 쓰기 | 근거 |
|---|---|---|---|---|
| `app_config` | 누구나(비로그인 포함) | - | 없음. 공개(`service_open_at`) 전이면 쓰기 버튼 대신 "12/21에 열려요" | [BE-01](BE-01-foundation.md) |
| `profiles` | 누구나(비로그인 포함). `id, nickname, avatar_path`만(`created_at` 없음) | 닉네임 수정은 `deadline_at` 전, 사진은 언제든 | 본인 행 수정. 생성은 `complete_profile`(공개 전에는 관리자만) | [BE-01](BE-01-foundation.md) |
| `user_settings` | 본인만 | - | 없음. `notify_channel`·`notify_email`은 `set_notify_channel`, `first_home_visit_at`은 `mark_home_visit` | [BE-01](BE-01-foundation.md) |
| `tree_cards` | 숨김 아닌 카드: 누구나. 숨긴 카드: 작성자·관리자 | 걸기·수정은 공개 후 `tree_deadline_at` 전, 삭제는 언제든 | 본인 카드 추가·수정(`template, drawing_path, stickers, letter`)·삭제 | [BE-03](BE-03-public-tree.md) |
| `card_likes` | 카드 작성자, 그리고 누른 본인 | 누르기·취소는 공개 후 `react_deadline_at`(12/31 23:59) 전 | 본인 좋아요 추가·삭제. 개수는 `tree_cards.like_count` | [BE-03](BE-03-public-tree.md) |
| `reports` | 관리자만(일반 사용자는 0행) | 공개 후 | 로그인 사용자가 `target_type`(`card`·`profile`·`gift`), `target_id`, `reason`으로 추가. 하루 20회. `gift`는 받은 사람만 개봉 후 | [BE-03](BE-03-public-tree.md), [BE-11](BE-11-open-reply.md) |
| `groups` | 같은 그룹 멤버. 비멤버는 `get_invite`. `id, name, invite_code, all_manito`만(`created_at`·`created_by` 없음) | - | 없음(`create_group`) | [BE-02](BE-02-gift-lock-rls.md), [BE-06](BE-06-groups-invite.md) |
| `group_members` | 같은 그룹 멤버. `group_id, user_id`만(`joined_at` 없음) | - | 없음(`create_group`, `join_group`) | [BE-02](BE-02-gift-lock-rls.md), [BE-06](BE-06-groups-invite.md) |
| `gift_boxes` (겉) | 같은 그룹 멤버. **보낸 사람 열 없음** | - | 없음(`place_gift` 등) | [BE-02](BE-02-gift-lock-rls.md) |
| `gift_box_contents` (속) | 보낸 사람: 항상. 받는 사람: 개봉 후. 그 밖: 끝까지 0행 | 받는 사람은 `now() >= open_at` | 없음(`place_gift` 등) | [BE-02](BE-02-gift-lock-rls.md), [BE-07](BE-07-gift-write.md) |
| `draws` | 같은 그룹 멤버 | 추첨 전에는 행 없음 | 없음 | [BE-10](BE-10-manito-draw.md) |
| `gift_replies` (P2) | 받은 사람, 보낸 사람 | 쓰기는 개봉 후 `react_deadline_at` 전 | 받은 사람이 상자당 1번 추가 | [BE-11](BE-11-open-reply.md) |
| `inquiry_messages` | 대화 주인(`user_id`)만. 운영진 답장 포함 | - | 없음(`send_inquiry`, `mark_inquiry_read`). 답장은 운영 대시보드가 postgres로 쓴다 | [BE-18](BE-18-inquiry-chat.md) |
| Storage `avatars` (공개) | 누구나 | - | 본인 폴더(`{user_id}/`)에 올리기·지우기 | [BE-01](BE-01-foundation.md) |
| Storage `card-images` (공개, P1) | 누구나 | 올리기는 걸기 마감 전 | 본인 폴더에 올리기. 지우기는 언제든 | [BE-15](BE-15-card-images.md) |
| Storage `gift-photos` (비공개) | 올린 본인, 개봉 후 받는 사람(사진·편지지 그림) | 올리기·바꾸기·지우기는 마감 전 | 본인 폴더에 올리기·바꾸기·지우기 | [BE-07](BE-07-gift-write.md), [BE-17](BE-17-gift-box-flow.md) |
| Storage `gift-faces` (공개) | 누구나(경로는 멤버만 아는 `gift_boxes.faces`에 있다) | 올리기·바꾸기·지우기는 마감 전 | 본인 객체(owner_id)만, 이름은 버킷 맨 위 `<uuid>.png`(보낸 사람 id를 넣지 않는다) | [BE-17](BE-17-gift-box-flow.md) |

클라이언트가 접근하지 않는 테이블: `banned_words`, `kakao_tokens`, `notification_logs`.

**화면별 대표 조회**

```ts
// 시각 설정 (마감·개봉 안내)
supabase.from('app_config').select('deadline_at, open_at, tree_deadline_at').single()

// 알림 받을 곳 (FE-18). 카카오톡 선택지를 켤지는 kakao_message_ready로 본다
supabase.from('user_settings').select('notify_channel, notify_email').single()
supabase.rpc('kakao_message_ready')

// 공개 트리: 무작위, 인기순. 작성자 정보는 profiles를 붙인다
// card_likes 때문에 tree_cards → profiles 경로가 둘이라 외래 키를 지정한다 (없으면 PGRST201)
supabase.rpc('random_tree_cards', { p_limit: 50 }).select('*, profiles!tree_cards_user_id_fkey(nickname, avatar_path)')
supabase.from('tree_cards').select('*, profiles!tree_cards_user_id_fkey(nickname, avatar_path)').order('like_count', { ascending: false })
// 내 카드 (없으면 null)
supabase.from('tree_cards').select('*').eq('user_id', myId).maybeSingle()
// 내가 이 카드에 좋아요를 눌렀나 (없으면 null)
supabase.from('card_likes').select('card_id').eq('card_id', cardId).eq('user_id', myId).maybeSingle()

// 내 그룹 목록: RLS가 내가 멤버인 그룹만 돌려준다
supabase.from('groups').select('id, name, all_manito')
// 그룹 멤버
supabase.from('group_members').select('user_id, profiles(nickname, avatar_path)').eq('group_id', groupId).order('user_id')
// 집 내부 상자 그림 (겉만)
supabase.from('gift_boxes').select('id, recipient_id, kind, box_color, ribbon_color, stickers, opened_at').eq('group_id', groupId)
// 받은 상자 목록 (겉만). 속은 꼭 open_gift RPC로 연다(gift_box_contents를 직접 읽으면 opened_at이 남지 않아 개봉률이 빠진다)
supabase.from('gift_boxes').select('*').eq('recipient_id', myId)
// 내가 보낸 선물 (속 + 겉)
supabase.from('gift_box_contents').select('*, gift_boxes(*)').eq('sender_id', myId)
// 추첨이 끝났나, 미전달 상자는 무엇인가 (추첨 전이면 null)
supabase.from('draws').select('executed_at, undelivered_box_ids').eq('group_id', groupId).maybeSingle()

// 문의하기 (FE-19): 마지막으로 받은 id 다음부터. 안 읽은 답장 수는 head만
supabase.from('inquiry_messages').select('id, sender, body, created_at, read_at').gt('id', lastId).order('id')
supabase.from('inquiry_messages').select('id', { count: 'exact', head: true }).eq('sender', 'admin').is('read_at', null)

// 사진 URL
supabase.storage.from('avatars').getPublicUrl(path)
supabase.storage.from('gift-photos').createSignedUrl(path, 3600)
```

그룹 홈과 집 내부에는 받은 개수를 숫자로 보여주지 않는다([기술 문서 4.2절](../../docs/superpowers/specs/2026-11-22-tech-stack-design.md)). `gift_boxes`를 직접 세면 숫자를 만들 수 있지만 화면에 쓰지 않는다.

## 선물 입력 형식 `GiftBoxInput` (BE-07, BE-08 공통)

```json
{
  "box_color": "red",
  "ribbon_color": "gold",
  "stickers": [{ "id": "star", "x": 0.4, "y": 0.2, "r": 45 }],
  "letter": "메리 크리스마스",
  "photo_paths": ["<내 user id>/<uuid>.jpg"],
  "youtube_id": "E8gmARGvPlI",

  "size": { "w": 150, "d": 120, "h": 100 },
  "faces": { "front": "<uuid>.png" },
  "spot": { "x": 0.62, "y": 0.9 },
  "letter_drawing_path": "<내 user id>/<uuid>.png",
  "layout": { "letter": {}, "photos": [], "record": null }
}
```

`letter`·`youtube_id`는 없으면 `null`, `photo_paths`는 없으면 `[]`. 셋 중 하나 이상 있어야 한다(`empty_contents`). 색과 스티커 id 목록은 디자이너가 정하며 DB는 형식만 검사한다. 스티커의 `r`은 시계 방향 회전 각도(정수 1~359도)이고, 돌리지 않은 스티커에는 없다. 서버는 그대로 저장만 하고, 화면이 읽을 때 정리한다. 리본 없음은 `ribbon_color: "none"`.

6단계 필드(BE-17)는 모두 생략할 수 있고, 생략하거나 `null`이면 기본값이다. `update_gift`도 같다(입력이 상자 전체를 대표한다).

| 필드 | 기본값 | 규칙 |
|---|---|---|
| `size` | `{w:150, d:120, h:100}` | 세 값 모두 정수, 각 80~200 |
| `faces` | `{}` | 키는 `front`·`right`·`back`·`left`·`top` 중 일부, 값은 내가 올린 `gift-faces` 객체 이름 `<uuid>.png`(예전 `<내 user id>/<파일명>`도 내 객체면 통과) |
| `spot` | `null`(자동 배치) | `x`·`y` 모두 숫자, 각 0~1 |
| `letter_drawing_path` | `null` | `gift-photos` 경로 `<내 user id>/<파일명>`. 편지지 그림만으로는 내용이 되지 않는다 |
| `layout` | `null` | 객체, 8KB 이하. 안쪽 모양은 프론트가 정한다 |

형식 에러: 상자가 객체가 아니거나 `box_color`·`ribbon_color`가 문자열이 아니면(`null` 포함), `stickers`가 배열도 `null`도 아니면 `invalid_gift_box`. `stickers`·`photo_paths`의 `null`은 `[]`로 본다. `size`·`faces`(객체, 면 이름 키, 문자열 값)·`spot`(둘 다 숫자)·`layout`(객체)의 형식이 틀리면 `invalid_gift_box`. 사진·`letter_drawing_path`가 본인 폴더 한 단계가 아니거나 `faces` 값이 내가 올린 `gift-faces` 객체가 아니면 `invalid_photo_path`. 범위(크기 80~200, `spot` 0~1, `layout` 8KB)는 `23514`. 길이·개수(편지 1000자, 사진 5장, 스티커 20개)와 YouTube id 형식도 테이블 제약이 `23514`로 막는다.
