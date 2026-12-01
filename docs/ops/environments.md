# 환경 목록 (BE-05)

비밀 값은 적지 않는다. 비밀 값은 GitHub Secrets, Supabase Edge Function Secrets, 팀 비밀번호 금고에만 둔다.

## 환경

| | 로컬 | 스테이징 | 운영 |
|---|---|---|---|
| Supabase | `supabase start` (`127.0.0.1:54321`) | ref `zuelutgquumulkzmyady`, 서울 | 12/19 배포 전에 만든다 |
| API URL | `http://127.0.0.1:54321` | `https://zuelutgquumulkzmyady.supabase.co` | - |
| 프론트 | `http://localhost:5173` | Vercel (주소 미정, FE와 정한다) | - |
| 배포 | - | `develop` 머지 → `.github/workflows/deploy-db.yml` | `main` 머지 → 같은 워크플로 |
| seed | `seed.sql` (테스트 계정, 공개 시각 과거로) | 넣지 않는다 | 넣지 않는다 |

프론트에 넘기는 값(공개 값): 스테이징 `VITE_SUPABASE_URL = https://zuelutgquumulkzmyady.supabase.co`, `VITE_SUPABASE_ANON_KEY` = 대시보드 Settings > API의 anon(public) key.

## 등록한 것 (스테이징)

**GitHub Secrets** (저장소 Settings > Secrets and variables > Actions)
- `SUPABASE_ACCESS_TOKEN`: 세부 권한 토큰. Project 읽기, Database 마이그레이션 쓰기, Edge Functions 쓰기만. 만료 90일(2026-11-30 발급 → 2027-02 말). 만료되면 Actions 로그에 `Unauthorized`가 나온다. 새 토큰을 만들어 이 값만 바꾼다.
- `STAGING_PROJECT_REF`, `STAGING_DB_PASSWORD`
- (운영을 만들면) `PROD_PROJECT_REF`, `PROD_DB_PASSWORD`. 비어 있으면 `main` 배포는 건너뛴다.

**Supabase Auth** (대시보드. `db push`는 Auth 설정을 올리지 않는다)
- Kakao provider 켬, 이메일 없는 사용자 허용 켬(로컬 `config.jsonc`의 `email_optional`과 같다). 구글은 P2.
- Redirect URLs: `http://localhost:5173/auth/callback`. Site URL과 Vercel 주소는 정해지면 추가한다.

**Edge Function Secrets**
- `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`, `TOKEN_ENC_KEY`(스테이징 전용으로 새로 만듦, 로컬과 다르다), `SITE_URL`(지금은 `http://localhost:5173`).
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`는 Supabase가 자동으로 넣는다.
- **`TOKEN_ENC_KEY`는 바꾸지 않는다.** 바꾸면 이미 저장된 카카오 토큰을 풀 수 없다. Supabase는 넣은 값을 다시 보여주지 않으므로, 운영 키는 팀 금고에 따로 둔다(12/25 토큰 삭제 후에는 지워도 된다).

**카카오 디벨로퍼스** (앱은 비즈 앱, 이메일 선택 동의)
- Redirect URI 추가: `https://zuelutgquumulkzmyady.supabase.co/auth/v1/callback`
- Web 사이트 도메인: Vercel 스테이징 주소가 정해지면 추가한다.

## 규칙

- **스키마는 마이그레이션 파일로만 바꾼다.** 대시보드에서 테이블을 직접 고치지 않는다.
- **원격에 올라간 마이그레이션 파일은 고치지 않는다.** `db push`는 `supabase_migrations.schema_migrations`에 없는 파일만 실행하므로, 이미 올라간 파일을 고쳐도 다시 실행되지 않는다. 고칠 것이 생기면 새 마이그레이션 파일을 추가한다. (2026-11-30 스테이징에 올라간 것: `20261125000100_base.sql`)
- **12/24 ~ 12/25 배포 금지.** 12/18 코드 동결 후에는 버그 수정만. 워크플로 첫 단계가 이 날짜(KST)에 실패로 멈춘다.
- 원격 작업은 먼저 `--dry-run`으로 무엇이 바뀌는지 본다. 워크플로도 `db push --dry-run` 결과를 로그에 남긴 뒤 올린다.
- 워크플로는 `develop`·`main`에서만 돈다(수동 실행 포함). 같은 프로젝트로 가는 배포는 한 번에 하나씩 돈다.
- **함수 배포가 실패하면** 마이그레이션은 이미 올라가 있고 함수만 예전 버전이다. Actions에서 그 실행을 Re-run 하거나 아래 `supabase functions deploy --use-api`를 손으로 돌린다(`db push`는 다시 돌려도 이미 올라간 파일을 건너뛴다).
- 운영 배포 승인: 코드로는 못 건다. 운영을 만들 때 저장소 Settings > Environments에 `production` 환경과 Required reviewers를 만들고 워크플로 job에 `environment: ${{ github.ref_name == 'main' && 'production' || 'staging' }}`를 붙인다.

## 손으로 배포하기 (Actions가 안 될 때)

`backend/`에서:
```bash
supabase login
supabase link --project-ref zuelutgquumulkzmyady
supabase db push --remote --dry-run
supabase db push --remote
supabase functions deploy --use-api
```
CLI v3는 `db push`가 기본으로 로컬 DB를 가리킨다. `--remote`가 없으면 로컬에만 적용되고 성공으로 끝난다.

## 스테이징 운영 메모

- 스테이징 `app_config`는 실제 일정(공개 12/21)이라 지금은 관리자만 가입·쓰기가 된다. 통합 확인 때 팀원도 쓰게 하려면 SQL Editor에서:
  ```sql
  update public.app_config set service_open_at = now() - interval '1 day';
  ```
  관리자 지정: `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '...';`
- 리허설(마감·개봉·알림)도 같은 방식으로 `app_config` 시각을 옮겨서 한다(기술 문서 4.1).
