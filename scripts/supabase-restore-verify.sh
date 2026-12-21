#!/usr/bin/env bash
# NEX backup restore-verify — consumer side.
#
# Given a backup directory produced by scripts/supabase-backup.sh,
# restore schema + data into a LOCAL throwaway Postgres instance and
# verify that every table's row count matches the manifest.
#
# Requires: docker (for the throwaway container) + psql client.
#   docker pull postgres:15
#
# This script NEVER writes to the live Supabase project. It only reads
# the backup files and writes to a container-local database that it
# tears down at the end.
#
# Exit code 0 = restore verified; non-zero = backup is NOT restorable.

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "usage: $0 <backup-dir>" >&2
  exit 2
fi
DIR="$1"
for f in schema.sql data.sql manifest.json; do
  if [[ ! -f "$DIR/$f" ]]; then
    echo "[verify] missing $DIR/$f" >&2; exit 2
  fi
done

if ! command -v docker >/dev/null 2>&1; then
  echo "[verify] docker not found on PATH — cannot stand up a throwaway Postgres." >&2
  exit 3
fi

CONT="nex-restore-verify-$$"
PORT="55432"
PASS="verify-$RANDOM"
echo "[verify] starting throwaway postgres container: $CONT on :$PORT"
docker run -d --rm \
  --name "$CONT" \
  -e POSTGRES_PASSWORD="$PASS" \
  -p "$PORT:5432" \
  postgres:15 >/dev/null

cleanup() {
  echo "[verify] stopping $CONT"
  docker stop "$CONT" >/dev/null || true
}
trap cleanup EXIT

# Wait for readiness (up to 30s).
for i in $(seq 1 30); do
  if docker exec "$CONT" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done

URI="postgresql://postgres:$PASS@127.0.0.1:$PORT/postgres"

echo "[verify] restoring schema"
psql "$URI" -v ON_ERROR_STOP=1 -f "$DIR/schema.sql" >/dev/null

echo "[verify] restoring data"
psql "$URI" -v ON_ERROR_STOP=1 -f "$DIR/data.sql" >/dev/null

echo "[verify] comparing row counts"
# Parse the manifest row_counts object and check each table.
FAILED=0
while IFS=$'\t' read -r table expected; do
  actual=$(psql "$URI" -Atc "select count(*) from public.\"$table\";" | tr -d '[:space:]')
  if [[ "$actual" != "$expected" ]]; then
    echo "  [MISMATCH] $table: expected $expected, got $actual"
    FAILED=$((FAILED+1))
  else
    echo "  [ok] $table: $actual"
  fi
done < <(
  jq -r '.row_counts | to_entries[] | [.key, (.value|tostring)] | @tsv' < "$DIR/manifest.json"
)

if [[ $FAILED -ne 0 ]]; then
  echo "[verify] $FAILED tables mismatched — backup is NOT restorable."
  exit 1
fi

echo "[verify] OK — schema + data restored, row counts match."
