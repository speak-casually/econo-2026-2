# 앱인토스 버전 올리기

## 브랜치 규칙: `develop`에 merge하지 않는다

토스 버전은 `toss/main`에서만 관리한다. `develop`은 운영 중인 웹사이트(eveday.space)에 자동 배포되므로, 합치면 지금 서비스를 덮어쓴다.

- `toss/main` → `develop`, `toss/main` → `main`: **금지.** PR도 열지 않는다. 열면 CI의 `toss-guard`가 실패한다.
- 토스 버전 작업: `toss/main`에서 브랜치를 따고, PR의 base도 `toss/main`으로 한다. 이 브랜치에서 딴 브랜치도 `develop`에 합치지 않는다.
- 웹사이트의 수정이 토스 버전에도 필요할 때: `develop` → `toss/main` 방향으로만 가져온다.
- 토스 버전에서 고친 것이 웹사이트에도 필요할 때: `develop`에서 새 브랜치를 따서 그 수정만 따로 옮긴다.

## 배포 순서

토스 버전은 같은 프론트를 `--mode toss`로 빌드한 것이다. 웹사이트 빌드에는 토스 코드가 들어가지 않는다.
아래는 토스 전용 Supabase 프로젝트를 새로 만들 때의 순서다. 운영 서버와 `develop`은 건드리지 않는다.

1. Supabase에서 새 프로젝트를 만든다. Authentication에서 이메일 가입(Allow new users to sign up)을 끈다.
   토스 로그인은 서버가 계정을 만들므로 꺼도 된다.
2. 앱인토스 콘솔 > 앱 > 개발 > mTLS 인증서에서 받은 두 파일을 시크릿으로 넣는다. 키는 저장소나 채팅에 올리지 않는다.
   ```bash
   cd backend
   supabase login
   supabase link --project-ref <토스 프로젝트 ref>
   supabase db push --remote --dry-run && supabase db push --remote
   supabase secrets set TOSS_MTLS_CERT_B64="$(base64 < 받은파일_public.crt | tr -d '\n')" \
                        TOSS_MTLS_KEY_B64="$(base64 < 받은파일_private.key | tr -d '\n')"
   supabase functions deploy toss-login youtube-meta toss-push-subscribe send-open-push --use-api
   ```
   `db push`는 링크된 프로젝트에 적용된다. 실행 전에 ref가 토스 프로젝트인지 확인한다.
3. `app_config`의 `service_open_at`을 토스 버전을 여는 시각으로 바꾼다. 나머지 네 시각은 토스 버전 화면이 쓰지 않는다.
   개봉일은 그룹장이 앱에서 정하고, 마니또 추첨은 개봉 시각이 지난 뒤 멤버가 처음 들어올 때 DB가 한다. 운영자가 돌릴 것은 없다.
4. 개봉 푸시를 준비한다. **콘솔은 앱 정보 검토가 끝나야 푸시를 만들게 해 준다.** 그래서 첫 버전은 `frontend/src/lib/tossApp.ts`의
   `PUSH_READY`를 `false`로 두어 "알림 받기" 버튼을 숨기고 5, 6번을 먼저 한다. 문구와 동의문이 승인되면 `true`로 바꾼 새 번들을 올린다.
   - 앱인토스 콘솔 > 푸시알림에서 발송 코드 `eveday-gift-open`인 기능성 메시지와 알림 동의문을 만들고 검수를 받는다.
     이동 화면은 `groups/{{groupId}}/open`이다. 승인 전에는 테스트 발송도 되지 않는다.
     발송 코드가 다르면 `frontend/src/lib/tossApp.ts`와 `backend/supabase/functions/send-open-push/index.ts`를 함께 고친다.
   - SQL 편집기에서 예약 작업이 쓸 값을 넣는다. 이 SQL은 저장소에 남기지 않는다.
     ```sql
     select vault.create_secret('https://<ref>.supabase.co', 'project_url');
     select vault.create_secret('<service_role key>', 'service_role_key');
     ```
   - 결과는 `select status, error, count(*) from toss_push_logs group by 1, 2;`로 본다.
     `failed`와 `sending`은 자동으로 다시 보내지 않는다. 기록이 아예 없으면 `select * from net._http_response order by created desc limit 5;`를 본다.
5. `frontend/.env.toss.local`에 토스 프로젝트의 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 넣고 빌드한다.
   ```bash
   cd frontend
   npm ci && npm run build:toss
   ```
   `eveday.ait`가 생긴다. `appName`은 `src/lib/tossApp.ts`에 있고 콘솔에 등록한 값과 같아야 한다.
6. 콘솔에 `.ait`를 올리고 QR로 토스 앱에서 연다. 한 번 이상 테스트해야 검토를 요청할 수 있다.
   확인할 것: 시작하기(로그인), 사진 올리기, 초대 링크 보내기와 받은 링크로 열기, 링크 복사, 뒤로가기, 노래 재생,
   알림 받기(동의창), 개봉 푸시가 오고 누르면 그 그룹의 개봉 화면으로 가는지, 마이에서 끄면 오지 않는지.

## 운영: 신고와 문의

설계는 [2027-01-02-toss-admin-design.md](../superpowers/specs/2027-01-02-toss-admin-design.md)에 있다.

- **운영자 지정.** 토스 앱에서 시작하기와 프로필 만들기를 마친 뒤 SQL 편집기에서 한 번 실행한다. 별명은 겹칠 수 있으니 먼저 id를 확인한다.
  ```sql
  select id, nickname, created_at from public.profiles where nickname = '<내 별명>';
  update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where id = '<위의 id>';
  ```
  로그아웃했다가 다시 시작하면 마이 > 관리 화면이 보인다. 다시 로그인해도 유지된다. 빼려면 `raw_app_meta_data - 'role'`로 바꾼다.
- **Discord 알림.** 웹훅 주소를 아는 사람은 누구나 그 채널에 글을 쓸 수 있다. 저장소에 남기지 않고 Vault에만 넣는다.
  ```sql
  select vault.create_secret('<웹훅 주소>', 'discord_webhook_url');
  -- 바꿀 때
  select vault.update_secret((select id from vault.secrets where name = 'discord_webhook_url'), '<새 주소>');
  ```
  알림이 오지 않으면 `select status_code, error_msg, created from net._http_response order by created desc limit 5;`를 본다. 성공은 204다.
- **데이터 삭제 요청.** 문의로 받는다. [runbook.md](runbook.md)의 "계정 삭제 요청" 순서대로 한다.
