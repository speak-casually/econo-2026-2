# BE-18 문의하기 채팅

- 주차: 운영 (12/22) · 우선순위: P1
- 근거: 정책명세서 7·8·9절(삭제 요청·문의 창구, 파기)
- 선행: BE-01, BE-03(쓰기 횟수 제한) · 이 작업을 쓰는 작업: FE-19, FE-12

## 목적

문의 이메일 대신 앱 안에서 운영진에게 묻게 한다. 사용자는 마이페이지에서 메신저처럼 메시지를 보내고, 운영진 답장을 같은 대화에서 본다. 운영진은 이 레포 밖의 운영 대시보드에서 postgres 권한으로 답한다.

## 동작 규칙

- 대화는 사용자당 하나다. 메시지마다 한 행이고, 대화 주인은 `user_id`, 보낸 쪽은 `sender`(`user`·`admin`)다.
- 사용자는 RLS로 **자기 대화만** 읽는다(운영진 메시지 포함). 테이블에 직접 쓰지 못한다(추가·수정·삭제 권한 없음).
- 보내기는 `send_inquiry`로만 한다. 로그인과 프로필이 있어야 한다. 앞뒤 공백·탭·줄바꿈·전각 공백을 지운 뒤 1~1000자(`char_length`), 보이는 글자가 하나는 있어야 한다. 1시간에 30회(`check_rate_limit('inquiry', ...)`).
- 공개 시각·마감과 무관하게 언제든 보낼 수 있다.
- `read_at`은 상대가 읽은 시각이다. 사용자가 대화 화면에서 운영진 메시지를 보면 `mark_inquiry_read`가 내 대화의 읽지 않은 운영진 메시지를 모두 읽음으로 둔다. 사용자 메시지의 `read_at`은 대시보드가 채운다(사용자 화면에는 보이지 않는다).
- 운영진 쪽(대시보드, postgres): 답장은 `insert into public.inquiry_messages (user_id, sender, body) values (<사용자>, 'admin', <본문>)`. 사용자 메시지를 읽으면 `read_at`을 채운다. 테이블 제약(1~1000자, 공백만 불가)은 대시보드에도 걸린다.
- 사용자를 지우면 `profiles`를 거쳐 대화도 지워진다. 1/31 파기(BE-14 `purge.ts`)에 따로 할 일은 없다.

## 인터페이스

```sql
public.inquiry_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  sender     text not null check (sender in ('user', 'admin')),
  body       text not null check (char_length(btrim(body)) between 1 and 1000 and body ~ '[^[:space:]　]'),
  created_at timestamptz not null default now(),
  read_at    timestamptz
)
-- 인덱스 (user_id, id)
```

- `rpc('send_inquiry', { p_body }) → inquiry_messages` 행 하나. 에러: `not_authenticated`, `profile_required`, `invalid_body`, `rate_limited`
- `rpc('mark_inquiry_read') → void`. 에러: `not_authenticated`
- 두 함수 모두 anon은 실행할 수 없다(`42501`).
- 읽기: `supabase.from('inquiry_messages').select('id, sender, body, created_at, read_at').gt('id', <마지막 id>).order('id')`
- 안 읽은 답장이 있나: `select('id', { count: 'exact', head: true }).eq('sender', 'admin').is('read_at', null)`

## 완료 조건

pgTAP `inquiry_chat.test.sql`:
- [ ] 보낸 글은 앞뒤 공백이 지워져 `sender = 'user'`로 저장된다. 이모지를 포함한 1000자는 되고 1001자, 공백만, 탭·전각 공백만, `null`은 `invalid_body`.
- [ ] 대시보드(postgres)도 공백만 있는 글은 넣지 못한다(`23514`).
- [ ] 내 대화(운영진 답장 포함)는 읽히고 다른 사람 대화는 0행. 직접 추가·수정·삭제는 `42501`.
- [ ] `mark_inquiry_read`는 내 대화의 운영진 메시지만 읽음으로 둔다. 내 메시지와 다른 사람 대화는 그대로다.
- [ ] 비로그인은 두 함수 모두 `42501`, 프로필이 없으면 `profile_required`.
- [ ] 1시간에 30번째까지 되고 31번째는 `rate_limited`. 2시간 전 기록은 세지 않는다.
- [ ] 사용자를 지우면 대화가 지워진다.

## 범위 밖

- 운영 대시보드(레포 밖). 새 문의·답장 알림(문자·메일·푸시)
- Supabase Realtime. 프론트는 2초마다 새 행을 읽는다(FE-19)
- 사용자 화면의 "읽음" 표시, 메시지 수정·삭제, 사진 첨부
