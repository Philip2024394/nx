# HQ Foundation — local-only, not yet wired

This directory is the **local engineering preparation** for the NEX HQ Admin
Control Centre. It exists so the security, identity, audit, bootstrap and
MFA primitives can be designed, written and tested as isolated modules
**before any production database or administrator capability is granted**.

## Status (as of v4 build-mode authorisation)

- ✅ Pure-TypeScript modules with unit tests (`.test.ts`).
- ✅ Zero network, zero disk, zero Supabase dependency.
- ✅ No production code path currently imports these modules.
- 🚫 No admin role has been granted.
- 🚫 No Supabase project is connected.
- 🚫 The canonical Supabase project reference is still BLOCKED pending
     owner reconciliation (see v3/v4 proposal §0).

## What's here

| Folder | Purpose |
|---|---|
| `session/` | HMAC-SHA256 cookie sign + timing-safe verify, extracted and independently testable. |
| `auth/` | Role tokens, permission map, elevation-token lifecycle (idle + absolute cap + revocation). |
| `audit/` | Append-only audit-event schema (zod) with canonical validation. |
| `bootstrap/` | One-time bootstrap token: 256-bit entropy, SHA-256 at-rest, expiry, attempt lock, operator binding. |
| `mfa/` | AES-256-GCM secret encryption with test-only KEKs. Key-versioned ciphertext envelope. |
| `db/` | Repository interface and an in-memory mock adapter. The real Supabase adapter is explicitly not created in this gate. |

## Running the tests

```
cd D:\nx
node --test --experimental-strip-types \
  src/lib/hq/session/hmac.test.ts \
  src/lib/hq/auth/roles.test.ts \
  src/lib/hq/auth/elevation.test.ts \
  src/lib/hq/audit/events.test.ts \
  src/lib/hq/bootstrap/token.test.ts \
  src/lib/hq/mfa/crypto.test.ts \
  src/lib/hq/db/memory-adapter.test.ts
```

Current suite: **62 tests, all passing** on Node v26. Node 20–22 requires
`--experimental-strip-types`. No test runner dependency is added.
Glob expansion is shell-dependent on Windows — list files explicitly.

## Deliberately NOT included at this gate

- Any `createClient(...)` from `@supabase/supabase-js` (package not installed).
- Any route handler (`app/api/hq/*`) — route wiring is a later gate.
- Any import from these modules by `src/app/` or `src/middleware.ts`.
- Any grant of admin role to any user, including the owner.
- Any dual-write logic between `store.json` and Supabase.

The database role strategy (Options A/B/C in v4 §2.1) remains an open
owner decision. `db/adapter.ts` defines the interface so both a
`service_role`-only runtime and a dual-role runtime can plug in later
without code churn in the consumers.
