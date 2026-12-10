-- BE-18 그룹 광장 실시간: 같은 그룹 멤버가 상자가 놓이고 바뀌는 것을 바로 본다.
-- postgres_changes는 받는 쪽 권한으로 RLS("gift_boxes: members read")를 거쳐 보내므로 다른 그룹의 겉은 새지 않는다.
-- 속(gift_box_contents)은 발행하지 않는다.
alter publication supabase_realtime add table public.gift_boxes;
