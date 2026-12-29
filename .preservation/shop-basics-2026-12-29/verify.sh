#!/usr/bin/env bash
# verify.sh — re-sha256 preserved Shop Basics untracked files and compare
# against untracked-inventory.txt. Exit 0 = ok, non-zero = mismatch.
set -euo pipefail

cd "$(dirname "$0")"

INV="untracked-inventory.txt"
if [[ ! -f "$INV" ]]; then
  echo "verify: missing $INV" >&2
  exit 2
fi

fail=0
while IFS=$'\t' read -r path size sha; do
  # skip comments / blanks
  case "$path" in
    ''|\#*) continue ;;
  esac
  if [[ ! -f "$path" ]]; then
    echo "MISSING: $path" >&2
    fail=1
    continue
  fi
  actual_size=$(stat -c %s "$path")
  actual_sha=$(sha256sum "$path" | awk '{print $1}')
  if [[ "$actual_size" != "$size" ]]; then
    echo "SIZE MISMATCH: $path expected=$size actual=$actual_size" >&2
    fail=1
  fi
  if [[ "$actual_sha" != "$sha" ]]; then
    echo "SHA MISMATCH: $path expected=$sha actual=$actual_sha" >&2
    fail=1
  fi
  if [[ "$actual_size" == "$size" && "$actual_sha" == "$sha" ]]; then
    echo "ok: $path"
  fi
done < "$INV"

if [[ "$fail" -ne 0 ]]; then
  echo "verify: FAIL" >&2
  exit 1
fi
echo "verify: OK"
exit 0
