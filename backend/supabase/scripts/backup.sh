#!/usr/bin/env bash
# 원격 프로젝트의 스키마와 데이터를 backend/backups/<시각>/ 에 저장한다 (BE-14).
# 사용: SUPABASE_DB_PASSWORD=... backend/supabase/scripts/backup.sh <project-ref>
# 데이터 덤프에는 auth.users와 암호화된 카카오 토큰이 들어 있다. 백업 폴더를 저장소 밖으로 옮기지 말고 팀 밖에 공유하지 않는다.
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "usage: $0 <project-ref>" >&2
  exit 1
fi
ref="$1"

dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$dir"

# CLI v3: 대상은 --remote=<ref>. 없으면 로컬 DB를 덤프하므로 반드시 붙인다.
supabase db dump --remote="$ref" -f "$dir/schema.sql"
supabase db dump --remote="$ref" --data-only --use-copy -f "$dir/data.sql"

echo "saved: $dir"
ls -l "$dir"
