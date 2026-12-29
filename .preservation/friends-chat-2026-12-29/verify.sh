#!/usr/bin/env bash
# verify.sh — re-compute sha256 for every preserved untracked file under
# this snapshot and compare against untracked-inventory.txt.
#
# Usage (from repo root):
#   bash .preservation/friends-chat-2026-12-29/verify.sh
#
# Exit 0 = every file present with matching sha256.
# Exit 1 = at least one drift detected (reported to stdout).
#
# Non-mutating. Read-only.

set -u
SNAP_DIR="$(cd "$(dirname "$0")" && pwd)"
INV="$SNAP_DIR/untracked-inventory.txt"
UNTRACKED_ROOT="$SNAP_DIR/untracked"

if [ ! -f "$INV" ]; then
  echo "FAIL: inventory not found at $INV" >&2
  exit 1
fi

fail=0
while IFS='|' read -r rel size expected; do
  # rel starts with ./
  f="$UNTRACKED_ROOT/${rel#./}"
  if [ ! -f "$f" ]; then
    echo "MISSING: $f"
    fail=1
    continue
  fi
  actual_size=$(stat -c%s "$f")
  actual_sha=$(sha256sum "$f" | awk '{print $1}')
  if [ "$actual_size" != "$size" ]; then
    echo "SIZE_DRIFT: $f expected=$size actual=$actual_size"
    fail=1
  fi
  if [ "$actual_sha" != "$expected" ]; then
    echo "SHA_DRIFT: $f expected=$expected actual=$actual_sha"
    fail=1
  fi
done < "$INV"

if [ $fail -eq 0 ]; then
  echo "OK: all preserved untracked files match inventory."
fi
exit $fail
