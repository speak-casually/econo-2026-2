-- 리허설 뒤 원래 세 시각으로 되돌린다 (20261125000100_base.sql의 app_config 초기값)
update public.app_config
   set deadline_at      = '2026-12-24 23:59:00+09',
       open_at          = '2026-12-25 12:25:00+09',
       tree_deadline_at = '2026-12-25 23:59:00+09';
select deadline_at, open_at, tree_deadline_at from public.app_config;
