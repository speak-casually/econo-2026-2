-- 개봉 전 마니또 보낸 사람 비밀: 멤버 시각
-- 모두 마니또 그룹은 면 그림을 올린 바로 뒤에 참여(join_group)한다. 그림 파일의 업로드 시각은 공개 버킷이라 누구나 읽으므로,
-- 멤버의 참여 시각(group_members.joined_at), 그룹을 만든 시각(groups.created_at = 만든 사람의 참여),
-- 프로필을 만든 시각(profiles.created_at = 초대 링크로 가입하자마자 참여한 사람)을 읽으면 받는 사람이 보낸 사람을 짚는다.
-- 그래서 세 열을 클라이언트에 주지 않는다. 열 권한만 있으면 xmin·ctid(참여 트랜잭션 번호·순서)도 읽을 수 없다.
-- groups.created_by(누가 맨 먼저 참여했나)도 클라이언트가 쓰지 않으므로 주지 않는다.
-- 이 세 테이블에 열을 더하면 여기에도 더해야 클라이언트가 읽는다.
revoke select on public.group_members from anon, authenticated;
grant select (group_id, user_id) on public.group_members to anon, authenticated;

revoke select on public.groups from anon, authenticated;
grant select (id, name, invite_code, all_manito) on public.groups to anon, authenticated;

revoke select on public.profiles from anon, authenticated;
grant select (id, nickname, avatar_path) on public.profiles to anon, authenticated;
