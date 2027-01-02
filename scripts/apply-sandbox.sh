#!/usr/bin/env bash
# Apply forward migrations into the LOCAL sandbox (supabase start).
# Uses psql directly against postgres://...:54322 (the local Docker
# Postgres). This path is NOT applicable to cloud Supabase — for a
# cloud sandbox use the SQL Editor + stage-2-harness.ts flow per
# docs/owner-runbook-launch.md.
#
# Guard: refuses to run if PGHOST is anything but 127.0.0.1/localhost,
# or if the project ref marker doesn't say "local-sandbox".

set -u
set -o pipefail

PSQL="/c/Program Files/PostgreSQL/18/bin/psql.exe"
if [ ! -x "$PSQL" ]; then PSQL="/c/Program Files/PostgreSQL/17/bin/psql.exe"; fi

# Load .env.sandbox.local
if [ ! -f .env.sandbox.local ]; then
  echo "missing .env.sandbox.local" >&2
  exit 2
fi
set -a
# shellcheck disable=SC1091
. .env.sandbox.local
set +a

REF="${NEX_SANDBOX_SUPABASE_PROJECT_REF:-}"
PGURI="${NEX_SANDBOX_POSTGRES_URL:-}"

if [[ "$REF" != "nx-local-sandbox" ]]; then
  echo "refuse: this script is for the local Docker sandbox only (ref=$REF)" >&2
  exit 2
fi
if [[ "$PGURI" != *"127.0.0.1"* && "$PGURI" != *"localhost"* ]]; then
  echo "refuse: PGURI must be a local Docker Postgres (got: $PGURI)" >&2
  exit 2
fi

echo "== sandbox apply =="
echo "ref=$REF"
echo "pg=$PGURI"
echo

# Bootstrap migration log
"$PSQL" "$PGURI" -v ON_ERROR_STOP=1 -c "create table if not exists nex_migration_log (id text primary key, applied_at timestamptz not null default now(), source text not null);" >/dev/null
echo "nex_migration_log ensured"

APPLIED=$("$PSQL" "$PGURI" -At -c "select id from nex_migration_log order by id;" 2>/dev/null)
echo "already applied: $(echo "$APPLIED" | grep -cv '^$') migrations"

ok=0
fail=0
skipped=0
declare -a FAILED_IDS

shopt -s nullglob
for f in migrations/[0-9][0-9][0-9][0-9]_*.sql; do
  name=$(basename "$f")
  # Skip rollback files
  if [[ "$name" == *_rollback.sql || "$name" == *rollback* ]]; then continue; fi
  id="${name:0:4}"
  if echo "$APPLIED" | grep -qx "$id"; then
    skipped=$((skipped+1))
    continue
  fi
  printf "  [%s] %-50s " "$id" "$name"
  if "$PSQL" "$PGURI" -v ON_ERROR_STOP=1 -q -f "$f" 2>/tmp/psql_err; then
    "$PSQL" "$PGURI" -v ON_ERROR_STOP=1 -q -c "insert into nex_migration_log (id, source) values ('$id', 'apply-sandbox.sh') on conflict (id) do update set applied_at = now();"
    echo "OK"
    ok=$((ok+1))
  else
    echo "FAIL"
    echo "    ---"
    sed 's/^/    /' /tmp/psql_err | head -15
    echo "    ---"
    fail=$((fail+1))
    FAILED_IDS+=("$id")
    # Continue — record errors; don't abort the whole pass so we can see all failures
  fi
done

echo
echo "== summary =="
echo "applied:  $ok"
echo "skipped:  $skipped (already in log)"
echo "failed:   $fail"
if [ "$fail" -gt 0 ]; then
  echo "failed ids: ${FAILED_IDS[*]}"
  exit 1
fi
exit 0
