#!/bin/bash
# 마지막 멤버 삭제 vs 동시 참여 경쟁 재현
# 로컬 supabase가 떠 있을 때 실행. 기대 출력: groups=1 members=1 (참여가 커밋되면 그룹이 남는다)
Q() { docker exec -i supabase_db_backend psql -U postgres -d postgres -qAt "$@"; }
G=99000000-0000-0000-0000-000000000001
U1=99000000-0000-0000-0000-0000000000a1
U2=99000000-0000-0000-0000-0000000000a2
Q <<SQL
delete from auth.users where id in ('$U1','$U2');
insert into auth.users (id, email) values ('$U1','r1@t.local'),('$U2','r2@t.local');
insert into public.profiles (id, nickname) values ('$U1','r1'),('$U2','r2');
insert into public.groups (id, name, created_by) values ('$G','race','$U1');
insert into public.group_members (group_id, user_id) values ('$G','$U1');
SQL
# 참여 쪽: join_group처럼 그룹 행을 잠그고 멤버를 넣은 뒤 2초 뒤 커밋
Q -c "begin; select 1 from public.groups where id='$G' for no key update; insert into public.group_members values ('$G','$U2'); select pg_sleep(2); commit;" >/dev/null &
sleep 0.5
# 삭제 쪽: 마지막 멤버 U1 삭제(트리거 발동)
Q -c "delete from public.group_members where group_id='$G' and user_id='$U1';"
wait
echo "groups=$(Q -c "select count(*) from public.groups where id='$G'") members=$(Q -c "select count(*) from public.group_members where group_id='$G'")"
Q -c "delete from auth.users where id in ('$U1','$U2'); delete from public.groups where id='$G';"
