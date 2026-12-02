-- 신고 처리 (BE-13). 대시보드 SQL 편집기(postgres)에서 한 줄씩 실행한다.

-- 목록: 신고 많은 순. hidden = 이미 숨김·초기화된 대상
select * from public.admin_list_reports();

-- 카드 숨김 / 해제
select public.admin_set_card_hidden('<card uuid>', true);
select public.admin_set_card_hidden('<card uuid>', false);

-- 프로필 초기화: 닉네임 '숨김 사용자', 사진 경로 비움 (파일은 지우지 않는다)
select public.admin_reset_profile('<user uuid>');

-- 그룹 현황, 지표
select * from public.admin_group_status();
select * from public.admin_metrics();
