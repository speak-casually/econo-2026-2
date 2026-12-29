# 그룹장이 정하는 개봉일 구현 계획

> **For agentic workers:** 이 세션에서 직접 만든다(native). 단계마다 확인하고 커밋한다.

**Goal:** 그룹장이 개봉일을 정하고, 열린 뒤에는 다음 개봉일을 정해 같은 그룹을 계속 쓴다.

**Spec:** [2026-12-29-toss-group-open-date-design.md](../specs/2026-12-29-toss-group-open-date-design.md)

## 약속 (서버와 화면이 함께 쓰는 이름)

- `gift_rounds(id, group_id, open_at)`: 그룹에서 `open_at`이 가장 늦은 줄이 이번 회차
- `gift_boxes.round_id`, `draws.round_id`(기본 키)
- `group_leader(p_group_id) → uuid`
- `set_open_date(p_group_id, p_open_at) → uuid`: `not_leader`, `invalid_open_date`
- `draw_round(p_round_id) → void`: `not_member`, `not_opened_yet`
- `place_gift` 등: `no_open_date`, `deadline_passed`
- `create_group(p_name, p_all_manito)`, `join_group(p_code)`: 마니또 상자를 받지 않는다
- `get_invite`에 `open_at`(다음 개봉일, 없으면 null)

## Review Focus

- 개봉 직전에 저장한 선물: 들어가거나 거절되며, 추첨에서 빠진 채 남지 않는다
- 두 명이 동시에 들어옴: 추첨은 한 번
- 화면을 연 채 개봉 시각이 지남: 새로고침 없이 열린 상태로 바뀐다
- 선물을 쓰는 사이 그룹장이 날짜를 바꾸거나 개봉됨: 쓰던 내용이 남는다
- 그룹장이 지난 날짜, 10분 안, 1년 뒤를 고름: 정할 수 없고 이유가 보인다

## 단계

- [ ] 1. 마이그레이션과 pgTAP(`gift_rounds.test.sql`, 기존 테스트를 회차에 맞춤)
- [ ] 2. 시간·그룹 상태(`lib/time.ts`, `features/group/home.ts`)와 개봉일 시트, 그룹 화면
- [ ] 3. 선물 쓰기·열기·답장, 지난 선물, 마이페이지
- [ ] 4. 그룹 만들기, 초대, 안내·소개 문구, 운영 문서
- [ ] 5. 전체 테스트, 두 빌드, 브라우저 확인(그룹장·멤버, 휴대폰·PC, 동시 추첨), PR
