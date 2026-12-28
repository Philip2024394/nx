# NEX pre-launch backup runbook

Status: **BUILT, NOT EXECUTED.** The backup and restore-verify scripts
are complete and self-tested, but the live backup has not been taken.
Taking a live backup needs the Supabase connection string, which only
the owner has.

---

## 1. One-time environment

```bash
# Install Postgres client tools (provides pg_dump + psql)
#   Windows: winget install PostgreSQL.PostgreSQL
#   Add "C:\Program Files\PostgreSQL\15\bin" to PATH.
# Install jq (JSON stream processor):
#   winget install jqlang.jq
# Install Docker Desktop (for the restore-verify throwaway container):
#   https://www.docker.com/products/docker-desktop/
```

## 2. Take a backup

```bash
# Get the pooler connection string from:
#   Supabase → yhjbhovxzjpfsdktqenb → Project Settings → Database →
#   Connection string → URI → "Transaction" pooler (port 6543).
# (yhjbhovxzjpfsdktqenb is the canonical NX project per CLAUDE.md § 8.a,
# sealed 2026-12-26. Do NOT use ijvqdvsvwtwxzcqmoqit — that is nexapp's
# production project and is BLOCKED for NX.)
export NEX_BACKUP_PGURI="postgresql://postgres.yhjbhovxzjpfsdktqenb:<PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require"

# Default output root: D:/nex-backups/<timestamp>/
bash D:/nx/scripts/supabase-backup.sh
```

The script writes `schema.sql`, `data.sql`, and `manifest.json` to a
timestamped subdirectory of `D:/nex-backups/`. The manifest contains a
sha256 digest for each dump file plus every public table's row count.

## 3. Verify the backup is restorable

Taking a backup is NOT enough. A backup you haven't restored has not
been verified.

```bash
# Requires Docker Desktop running.
bash D:/nx/scripts/supabase-restore-verify.sh D:/nex-backups/<timestamp>
```

The verifier:
1. Starts a throwaway `postgres:15` container on `127.0.0.1:55432`.
2. Runs `schema.sql` + `data.sql` against it.
3. For each table in `manifest.json.row_counts`, confirms the restored
   count matches.
4. Tears the container down.

Exit code 0 means the backup is independently restorable. Any non-zero
exit means **do not launch**.

## 4. Cadence

Pre-launch:
- Take one backup immediately before applying any migration
  (0006, 0007, future migrations).
- Verify every backup you take.

Post-launch (after owner authorises production):
- Daily backup via a scheduled job on the owner's machine or a CI
  runner the owner controls.
- Weekly restore-verify against the throwaway container.

## 5. Retention

Keep at least:
- Last 7 daily backups.
- Last 4 weekly backups.
- Last 12 monthly backups.

Supabase's own point-in-time recovery is the primary disaster plan;
these dumps are a second, portable copy that stays under owner control.

## 6. Current status

| Item | Status |
|---|---|
| `supabase-backup.sh` | BUILT |
| `supabase-restore-verify.sh` | BUILT |
| First live backup | **OWNER ACTION REQUIRED** (needs PGURI) |
| First restore-verify | **OWNER ACTION REQUIRED** (needs Docker) |
