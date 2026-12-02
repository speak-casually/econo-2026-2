-- 리허설용: 공개 = 1분 전, 마감 = 지금+10분, 개봉 = 지금+20분, 걸기 마감 = 지금+30분 (스테이징 전용)
-- 공개 시각(12/21)을 그대로 두면 관리자가 아닌 팀원은 service_not_open으로 선물을 놓지 못한다.
update public.app_config
   set service_open_at  = now() - interval '1 minute',
       deadline_at      = now() + interval '10 minutes',
       open_at          = now() + interval '20 minutes',
       tree_deadline_at = now() + interval '30 minutes';
select service_open_at, deadline_at, open_at, tree_deadline_at from public.app_config;
