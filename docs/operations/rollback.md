# NX Rollback Runbook

Owner-sealed draft, 2026-12-29. "Rollback" here means "put the last
known-good version back in front of users, fast, with no data loss."
It is the first tool in the incident-response toolbox (see
`docs/operations/incident-response.md`).

## 1. What can be rolled back cleanly

| Layer | Rollback mechanism | Notes |
|---|---|---|
| Next.js app (Cloudflare Workers) | `wrangler rollback` to the previous deployment | Stateless. Safe to roll back whenever. |
| Static assets (public/) | Redeploy prior version | Served from Workers bundle; rolls back with the app. |
| JSON store (`data/store.json`) | Restore from backup file | See `docs/backup-runbook.md`. **This is a file copy — not a transaction rollback. Writes between the backup time and now are lost.** |
| Supabase schema (when migrations applied) | Run the paired down-migration | Each applied migration has a numbered `down` file. Does **not** rebuild data — only reverses schema. |
| Supabase data | Point-in-time restore from the Supabase dashboard | PITR is a paid feature; confirm enabled before relying on it. |
| R2 object storage | Objects are keyed by upload path and immutable after write | "Rollback" means restoring pointers in the DB; the object itself survives. |

## 2. Rolling back the app

The deploy artefact is the Cloudflare Workers bundle produced by
`pnpm exec opennextjs-cloudflare build`. Previous deployments stay
retained in the Cloudflare dashboard.

1. Confirm the incident needs rollback (not forward-fix). See
   `docs/operations/incident-response.md` section 4.
2. From the Workers dashboard or `wrangler`:
   ```
   wrangler deployments list
   wrangler rollback --message "SEV-<n>: <one-line reason>"
   ```
3. Watch `/api/health` and `/api/ready` for 2 minutes. 200 both, and
   the readiness optional-subsystem map reports what you expect.
4. Smoke-check one sign-in + one send-message against the live site
   from an actual device, not the office network.
5. Post status update.

Do not roll back the app if the incident is a data issue — rolling
back the code with the data still in its broken shape will not help,
and may create *two* problems. In that case, forward-fix.

## 3. Rolling back data

### 3.1 JSON store

Today the authoritative user data lives in `data/store.json`. Backups
are taken per `docs/backup-runbook.md`. Rolling back:

1. Stop the Workers deploy serving traffic (or deploy a short-lived
   maintenance response).
2. Replace `data/store.json` with the chosen backup.
3. Restart the Workers deploy.
4. Communicate the exact data window that was lost (e.g. "writes
   between 14:05 UTC and 14:40 UTC are not in the restored file").

**Never partial-merge** a backup on top of live data by hand. It is
too easy to double-apply rows or lose the newer copy of a user's row.

### 3.2 Supabase (when bound)

For schema issues, run the down-migration matching the one you are
reversing. Migration files live in `nx-supabase/migrations/` (or the
equivalent location when the directive promotes them).

For data issues, Supabase's own Point-in-Time Recovery is the tool.
PITR requires:
- the feature enabled on the project (paid tier)
- a target timestamp *before* the corrupting write landed

If PITR is not enabled, you do not have a Supabase rollback option.
Fall back to the JSON-store cascade (if the data in question also
exists in the JSON store) or declare data loss and inform affected
users.

## 4. Rolling back an env-var change

1. Note the change (which var, old value → new value, who changed).
2. In the Cloudflare secret store, set the var back to its prior
   value.
3. `wrangler deployments list` — the active deployment picks up env
   from the secret store at the next request; a redeploy is not
   required unless the env is baked into a build-time check.
4. Confirm via `/api/ready` that the affected subsystem flips back
   to `configured: true`.

## 5. Rolling back a migration ALREADY APPLIED

Sealed rule: no migration may be applied to the canonical Supabase
project without the owner's explicit, dated authorisation and
evidence that the down-migration has been tested against a sandbox
copy of the same project.

If a migration was applied without that gate: stop, document what
was applied, and seek the owner's instruction before running the
down.

## 6. "Just revert" is not always rollback

Reverting a git commit is a CODE action. It does not:
- Remove rows that the reverted code inserted.
- Restore rows that the reverted code deleted.
- Undo Stripe charges that already captured.
- Un-send webhook deliveries.

For any user-visible data effect, pair the git revert with the
appropriate data rollback above.

## 7. After any rollback

1. Freeze further deploys to that surface until the incident is
   understood.
2. Reproduce the root cause in dev before the next deploy. Do not
   deploy "a fix" until you can show it fails without the fix and
   passes with it.
3. Record in the post-incident note (see incident-response.md §6)
   which rollback was used and whether it worked cleanly.
