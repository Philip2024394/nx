# Migration 0044 — Rollback Security Implications & Future SECURITY DEFINER Control

Prepared 2026-12-28 as part of the Workstream B correction pass.
Owner decision to be recorded before 0044 is applied to any database.

## Why this document exists

Claude B's Stage 1 review flagged two things that are specific to 0044 and
that are not covered by the normal migration-review checklist:

1. **Rollback is a security downgrade, not a harmless revert.** This differs
   from every other migration in the 0040 series.
2. **The allowlist approach is correct but fragile over time** — any new
   SECURITY DEFINER function added in a later migration that does not include
   its own REVOKE/GRANT will silently remain publicly executable.

## Rollback — explicit security assessment

`migrations/0044_privilege_hardening_rollback.sql` executes, for every
function in the allowlist:

```sql
revoke execute on function <name>(<args>) from service_role;
grant  execute on function <name>(<args>) to   public;
```

### What this means in practice

- After 0044 forward: anon and authenticated roles cannot invoke these functions
  through PostgREST. Only service_role can. This is the intended security
  posture.
- After 0044 rollback: service_role is explicitly revoked, but PostgreSQL's
  default is that EXECUTE on functions in `public` is granted to PUBLIC. A
  GRANT to PUBLIC is inherited by service_role, anon, authenticated, and any
  future role. **Service-role callers continue to function**, but the hardening
  is gone — anon / authenticated once again can call these functions directly.
- **The rollback does not restore the pre-0044 state.** Pre-0044, each function
  had its creator-granted defaults, which may have included explicit grants to
  specific roles depending on the migration that created it. The rollback
  forces every function to the same "PUBLIC EXECUTE" baseline.

### Classification

- **Not** a data-destructive rollback.
- **Is** a security-reducing rollback.
- Should be treated under the same change-control rules as a schema-level
  security change — i.e. emergency-only, with incident logging, not a routine
  "something looks off, let me undo this" operation.

### Owner-level control proposal

1. Rollback should require written authorisation naming `0044_privilege_hardening_rollback.sql`
   and the reason.
2. If a production incident requires 0044 to be rolled back, a follow-up
   forward migration (call it 0046) should be prepared concurrently that
   restores the equivalent hardening via a corrected allowlist — so the
   window between rollback and re-hardening is minimised and auditable.
3. The rollback file itself should keep its "REDUCES SECURITY" banner so a
   future reviewer cannot miss the warning.

## Future SECURITY DEFINER functions — control requirement

Migration 0044's allowlist is a snapshot of all SECURITY DEFINER functions in
the public schema as of the authoring date. Any future migration that introduces
a new SECURITY DEFINER function creates a gap:

- If the new migration includes its own `revoke execute ... from public, anon,
  authenticated` and `grant execute ... to service_role`, the function is
  self-hardened — 0044 does not need to cover it. **This is the correct pattern.**
  Migrations 0042, 0043, 0017 (and others) already follow it.
- If the new migration does **NOT** include those REVOKE/GRANTs, the function
  is created with the PostgreSQL default of `PUBLIC EXECUTE`. It is now callable
  by anon and authenticated through PostgREST. 0044 does not sweep it up
  retroactively because 0044's allowlist is static.

### Control rules (proposed for owner acceptance)

1. **Every new `create ... function` statement in `public` that uses
   `security definer` MUST include an explicit REVOKE from
   {public, anon, authenticated} and a GRANT to the role(s) that may legitimately
   call it.** This should be enforced by migration review and by the pre-deploy
   static check listed below.
2. **A static-check script** (pre-deploy, can run against the migration files
   without DB access) should flag any migration that creates a SECURITY DEFINER
   function without a sibling REVOKE/GRANT for that exact signature. This has
   been logged as a Stage 2 prerequisite.
3. **Allowlist drift audit**: before each future migration series is applied,
   re-run query (C) in `docs/0044-pg_proc-verification-query.sql` against the
   target database to detect any SECURITY DEFINER function that is not covered
   by a REVOKE/GRANT. This is cheap (sub-second) and catches both human error
   and third-party (extension) functions that may have been added.
4. **Convention in the `migrations/` directory**: new migration headers should
   state "SECURITY DEFINER functions declared: none" or list them. This gives
   the reviewer a cue to look for the REVOKE/GRANT pair.

## Summary for owner decision

- 0044's rollback is a security downgrade, not a routine revert.
  Change-control should treat it accordingly.
- 0044 is correct for the surface it covers at the authoring date.
- The allowlist cannot silently become incomplete as long as the per-migration
  REVOKE/GRANT convention is enforced.
- No code change is required in this correction pass — the control is procedural
  and should be adopted alongside the Stage 2 sandbox acceptance plan.
