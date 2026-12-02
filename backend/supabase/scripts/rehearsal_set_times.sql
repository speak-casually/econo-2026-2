-- 리허설용: 마감 = 지금+10분, 개봉 = 지금+20분, 걸기 마감 = 지금+30분 (스테이징 전용)
update public.app_config
   set deadline_at      = now() + interval '10 minutes',
       open_at          = now() + interval '20 minutes',
       tree_deadline_at = now() + interval '30 minutes';
select deadline_at, open_at, tree_deadline_at from public.app_config;
