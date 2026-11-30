-- 계정 삭제(삭제 요청 수동 처리, 정책 §7) 때 연쇄 삭제를 바로잡는다

-- 1) 보낸 사람이 지워지면 속(gift_box_contents)은 sender_id 연쇄로 지워지지만, 겉(gift_boxes)에는 보낸 사람 열이 없어
--    내용 없는 상자가 남았다. 받는 사람은 빈 선물을 열고, 빈 마니또 상자는 추첨에서 누군가에게 배정된다.
--    속이 지워지면 그 겉도 지운다. delete_gift처럼 겉을 먼저 지운 경우에는 이미 없으므로 아무 일도 하지 않는다.
create function public.delete_box_with_contents() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  delete from public.gift_boxes where id = old.box_id;
  return null;
end;
$$;

create trigger gift_box_contents_delete_box
  after delete on public.gift_box_contents
  for each row execute function public.delete_box_with_contents();

-- 2) groups.created_by가 on delete cascade라서, 그룹을 만든 사람이 지워지면 그룹과 다른 멤버의 선물까지 모두 사라졌다.
--    만든 사람은 일반 멤버이고 방장 권한이 없으므로(요구사항 6.1) 기록만 비운다.
alter table public.groups alter column created_by drop not null;
alter table public.groups drop constraint groups_created_by_fkey;
alter table public.groups add constraint groups_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;
