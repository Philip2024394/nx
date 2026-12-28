# Stage E · P4 — Account-identity security audit

Owner-sealed Stage E (2026-12-26) rejects the premise that `NexUser.identity_state = 'claimed'` alone proves account ownership. This document is the honest map of the current NX account-identity + session boundary and the Stage E hardening applied against it. **No migrations are applied, no deployment is done, no commits are made by this document — it is evidence, not an apply plan.**

## Summary table

| Question | Finding | Evidence |
|---|---|---|
| 1. How an account becomes claimed | Self-asserted `displayName` + `slug` + Terms/Privacy acceptance under a signed `nex_sid` cookie. No out-of-band verification (no email OTP, no phone, no passkey). | `src/app/api/claim/route.ts:72-143`, `src/lib/data/store.ts:1319-1346` |
| 2. How claimed identity is linked to an authenticated account | `nex_sid` HMAC cookie is the sole persistent proof. `sid → Session.userId → NexUser`. No secondary binding (device key, refresh token, IP, UA, fingerprint). | `src/lib/session/session.ts:22-67`, `src/lib/data/store.ts:1352-1372`, `src/lib/types.ts:11-21` |
| 3. Can a stolen valid `nex_sid` impersonate the account? | Yes, until cookie expiry (1 year), across any IP/UA/device. No per-request re-binding exists. | `src/middleware.ts:20-110` |
| 4. Session expiry / rotation / revocation | Absolute 1-year `Max-Age`. Rotation on recovery sign-in. **Before Stage E:** no rotation on claim. Rotation on explicit logout via cookie clear + sid delete. | `src/lib/session/rotate.ts`, `src/app/api/account/route.ts:10-11,73-74` |
| 5. Does logout invalidate the prior cookie value server-side? | Logout (DELETE `/api/account`) deletes all sid rows for the user AND clears the cookie. A retained copy of the old cookie resolves to an unknown-sid on next request and is treated as a fresh guest. | `src/lib/data/store.ts:1200-1210`, `src/app/api/account/route.ts:73-74` |
| 6. Does account change / recovery invalidate previous sessions? | Account deletion: yes (all sid rows deleted). Recovery sign-in: yes (sid rotated). Profile edits (displayName/country/about): no. Email verification gate: not yet in code (noted in `session-identity.ts` as pending migration 0018). | `src/lib/data/store.ts:1200-1210`, `src/lib/account/recovery.ts:35-36`, `src/lib/hire/session-identity.ts:32-35` |

## Pre-Stage-E posture

The model prior to Stage E is `self-asserted-flag + HMAC-signed cookie`:

- A guest holding a valid `nex_sid` posts `{ displayName, slug, acceptedTerms, acceptedPrivacy, versions }` to `/api/claim`. The server validates shape + versions, flips the user's `state` from `guest` to `claimed`, and preserves `visitor.id` so drafts and conversations carry over.
- On subsequent requests, the middleware HMAC-verifies the cookie. If the signature matches, the sid resolves to `Session.userId`, which resolves to the user row. `state === 'claimed'` is then the sole in-band proof that this is a real account and not a transient.
- There is no device binding, no refresh-token rotation, no IP/UA pinning, no server-side revocation list consulted beyond the sid row itself existing.

Consequence: anyone with access to a valid `nex_sid` cookie value (via XSS exfiltration limited by `HttpOnly`, via a shared browser profile, via a lost/stolen device, or via a pre-claim guest session that was later claimed without rotation) can act as the claimed account until the cookie's absolute `Max-Age` elapses.

## Stage E hardening — rotate sid on claim

**Threat addressed**: a pre-claim guest sid held by a third party (e.g., a phone briefly borrowed, a shared public terminal, a reset-but-not-logged-out device) remains valid and account-owning **after** the legitimate owner claims the identity. Because claim preserves `visitor.id`, every copy of the pre-claim cookie becomes a copy of the authenticated account cookie.

**Hardening**: `/api/claim` now calls `rotateSession(claimed.id, previousSid)` immediately after `claimGuest` returns and before responding. This:

1. Mints a fresh 24-byte random sid, HMAC-SHA256-signed with `NEX_SESSION_SECRET`.
2. Writes a new `Session { sid: new, userId: claimed.id, createdAt, lastSeenAt }` row.
3. **Deletes the pre-claim sid row from the store**, so any retained copy of the old cookie resolves to an unknown-sid on next request and is treated as a fresh guest (not the claimed account).
4. Sets the new signed cookie in the response with the `COOKIE_OPTS` flags: `HttpOnly, SameSite=Lax, Secure (prod), Path=/, Max-Age=1y`.

**What this does NOT fix**:

- A `nex_sid` stolen **after** a legitimate claim is still valid until the owner logs out, deletes the account, or uses recovery sign-in to force rotation. There is no IP/UA re-binding, no refresh-token rotation on each request.
- There is still no out-of-band proof that the claimed account's `displayName` + `slug` are owned by a real, reachable person. The claim is self-asserted.
- Profile edits still do not trigger session invalidation.
- Email verification remains out of scope until migration 0018 is applied.

These remaining gaps are documented, not fixed by Stage E. The owner's bottom line — "keep the database gate closed until the real workflow is complete AND the claimed-account security model is proven sound" — is respected by leaving migration apply gated and by surfacing the residual risks explicitly.

## Hire-specific actor gate — unchanged logic, strengthened precondition

`src/lib/hire/session-identity.ts::requireClaimedHireActor` continues to require:

1. A valid HMAC-signed `nex_sid` cookie (via `getOrCreateVisitor`).
2. Visitor is not transient (`id` / `nexId` do not start with `transient-`).
3. `isClaimed(visitor.state)`.

Rotation on claim strengthens (3) because the post-claim sid in the caller's cookie is cryptographically distinct from any pre-claim copy, so a pre-claim bearer no longer satisfies the gate by holding a now-claimed account's cookie.

## Test evidence

- `src/app/api/claim/route.test.ts` — pins: rotation happens on first claim; pre-claim sid is deleted; response Set-Cookie carries the new signed cookie; double-claim (already `claimed`) is a no-op (no rotation, no sid churn); rejected claim does not rotate.
- `src/lib/session/rotate.test.ts` — pins the pure rotator: new sid generated, previous sid deleted when known, result carries `signedCookie` with the HMAC format.
- `src/lib/hire/session-identity.test.ts` — unchanged; the gate still rejects transient and guest states.
- Full suite: `npm test` → 520 tests before Stage E P4; see BUILT/WIRED/VERIFIED report for post-change total.

## What is still residual risk

1. **Cookie theft post-claim** — mitigated only by HttpOnly, Secure (prod), and SameSite=Lax. No per-request binding; a copied cookie still works until deletion or recovery rotation.
2. **No proof of real-world identity** — `displayName` + `slug` are self-asserted; the only legal artefact on file is the Terms/Privacy acceptance snapshot.
3. **Email verification gate not yet applied** — session-identity.ts carries the comment acknowledging migration 0018 is the lever; the Hire gate does not read email_verified today.
4. **No rotation on profile change** — if a display-name or slug change is treated as a security-relevant event in future, rotation would need to be added there too.

These are intentionally left for owner review and are NOT addressed by Stage E. Stage E's P4 deliverable is: the audit above, the sid-rotate-on-claim hardening, and tests that pin the new behaviour.
