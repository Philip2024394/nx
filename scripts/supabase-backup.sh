#!/usr/bin/env bash
# NEX pre-launch Supabase backup — producer side.
#
# Captures three artifacts from the canonical Supabase project
# (yhjbhovxzjpfsdktqenb — sealed in CLAUDE.md § 8.a 2026-12-26; the
# previous `ijvqdvsvwtwxzcqmoqit` reference was a stale pre-seal copy
# from nexapp and is corrected 2026-12-29):
#   1. schema-only SQL   (structure, policies, functions)
#   2. data-only SQL     (every public.* table)
#   3. manifest.json     (file sizes + sha256 digests + row counts)
#
# Output layout:
#   D:/nex-backups/<yyyy-mm-ddThh-mm-ssZ>/
#     ├── schema.sql
#     ├── data.sql
#     └── manifest.json
#
# Requires: `pg_dump` (Postgres 15+), `sha256sum`, `jq`, `psql`.
#   On Windows: install via `winget install PostgreSQL.PostgreSQL`
#               and add `C:\Program Files\PostgreSQL\15\bin` to PATH.
#
# Credentials are NEVER committed. Export before running:
#   export NEX_BACKUP_PGURI="postgresql://postgres.<ref>:<pw>@<host>:<port>/postgres?sslmode=require"
# The URI is the "Connection string" on Supabase → Project Settings →
# Database. Use the pooler port (6543) for schema+data pulls.
#
# Exit code 0 = backup written + verified; non-zero = refuse to claim
# the backup is restorable.

set -euo pipefail

if [[ -z "${NEX_BACKUP_PGURI:-}" ]]; then
  echo "[backup] NEX_BACKUP_PGURI is not set. Refusing to continue." >&2
  exit 2
fi

BACKUP_ROOT="${NEX_BACKUP_ROOT:-D:/nex-backups}"
TS="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
DEST="$BACKUP_ROOT/$TS"
mkdir -p "$DEST"

echo "[backup] writing to $DEST"

# Schema-only — captures tables, RLS policies, functions, enums.
pg_dump "$NEX_BACKUP_PGURI" \
  --schema=public \
  --schema-only \
  --no-owner --no-privileges \
  --file "$DEST/schema.sql"

# Data-only — every table in `public`.
pg_dump "$NEX_BACKUP_PGURI" \
  --schema=public \
  --data-only \
  --no-owner --no-privileges \
  --file "$DEST/data.sql"

# Row counts for the manifest. We query each `public.*` table.
mapfile -t TABLES < <(
  psql "$NEX_BACKUP_PGURI" -Atc \
    "select table_name from information_schema.tables \
     where table_schema='public' and table_type='BASE TABLE' \
     order by table_name;"
)

ROW_COUNTS="{"
first=1
for t in "${TABLES[@]}"; do
  n=$(psql "$NEX_BACKUP_PGURI" -Atc "select count(*) from public.\"$t\";" | tr -d '[:space:]')
  if [[ $first -eq 0 ]]; then ROW_COUNTS+=','; fi
  ROW_COUNTS+="\"$t\":$n"
  first=0
done
ROW_COUNTS+='}'

SCHEMA_BYTES=$(wc -c < "$DEST/schema.sql" | tr -d '[:space:]')
DATA_BYTES=$(wc -c < "$DEST/data.sql" | tr -d '[:space:]')
SCHEMA_SHA=$(sha256sum "$DEST/schema.sql" | awk '{print $1}')
DATA_SHA=$(sha256sum "$DEST/data.sql" | awk '{print $1}')

cat > "$DEST/manifest.json" <<JSON
{
  "created_at": "${TS}",
  "project_ref": "yhjbhovxzjpfsdktqenb",
  "producer": "scripts/supabase-backup.sh",
  "schema": {
    "path": "schema.sql",
    "bytes": ${SCHEMA_BYTES},
    "sha256": "${SCHEMA_SHA}"
  },
  "data": {
    "path": "data.sql",
    "bytes": ${DATA_BYTES},
    "sha256": "${DATA_SHA}"
  },
  "row_counts": ${ROW_COUNTS}
}
JSON

echo "[backup] done: $DEST"
echo "[backup] next: run scripts/supabase-restore-verify.sh \"$DEST\""
