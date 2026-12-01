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
revoke execute on function public.delete_box_with_contents() from public, anon, authenticated;

-- 2) groups.created_by가 on delete cascade라서, 그룹을 만든 사람이 지워지면 그룹과 다른 멤버의 선물까지 모두 사라졌다.
--    만든 사람은 일반 멤버이고 방장 권한이 없으므로(요구사항 6.1) 기록만 비운다.
alter table public.groups alter column created_by drop not null;
alter table public.groups drop constraint groups_created_by_fkey;
alter table public.groups add constraint groups_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

-- 3) 멤버가 0명이 된 그룹은 지운다. 남겨 두면 초대 코드로 아무나 들어올 수 있고, 파기(BE-14 purge) 뒤에도 그룹 이름이 남는다.
--    그룹을 통째로 지울 때(cascade)는 그룹이 이미 없으므로 아무 일도 하지 않는다.
create function public.delete_empty_group() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  -- 그룹 행을 먼저 잠근다. join_group도 같은 행을 잠그므로, 동시 참여가 커밋된 뒤에 멤버 수를 다시 센다.
  -- 한 문장(delete ... where not exists)으로 쓰면 참여가 끝나기 전 스냅샷으로 세어 새 멤버째 그룹을 지운다.
  perform 1 from public.groups where id = old.group_id for update;
  if not exists (select 1 from public.group_members where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
  end if;
  return null;
end;
$$;

create trigger group_members_delete_empty_group
  after delete on public.group_members
  for each row execute function public.delete_empty_group();
revoke execute on function public.delete_empty_group() from public, anon, authenticated;
