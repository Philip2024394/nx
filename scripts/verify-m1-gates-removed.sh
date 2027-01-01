#!/usr/bin/env bash
# Static verifier for M-1 (owner-sealed 2026-12-29).
#
# Grep the two M-1 target files for every symbol that M-1 was
# supposed to remove. Exit 0 iff none of them appear. Intended for
# the verifier lane defined in
# docs/friends-chat-m1-preparation-2026-12-29.md §5.1 row T-6.
#
# Usage:
#   bash scripts/verify-m1-gates-removed.sh
#   # Expect: exit 0, prints "M-1: OK".
#
# The script never writes to the tree and performs no network I/O.

set -u

FILES=(
  "src/app/api/messages/route.ts"
  "src/app/api/chat/relay/route.ts"
)

# Symbols that MUST NOT appear in either target after M-1.
FORBIDDEN=(
  "resolveTier"
  "persistenceTarget"
  "tier_requires_relay"
  "tier_unavailable"
  "use_transactional_path"
  "gateActive"
)

fail=0
for f in "${FILES[@]}"; do
  if [[ ! -f "$f" ]]; then
    echo "M-1: FAIL — missing target file: $f"
    fail=1
    continue
  fi
  for sym in "${FORBIDDEN[@]}"; do
    if grep -nE "\b${sym}\b" "$f" >/dev/null 2>&1; then
      echo "M-1: FAIL — ${sym} still present in ${f}:"
      grep -nE "\b${sym}\b" "$f"
      fail=1
    fi
  done
done

if [[ $fail -ne 0 ]]; then
  exit 1
fi

echo "M-1: OK — no forbidden tier-gate symbols in:"
for f in "${FILES[@]}"; do echo "  - $f"; done
exit 0
