# NX Incident Response

Owner-sealed draft, 2026-12-29. Covers a single-operator launch — the
"on-call rotation" and the "incident commander" are the same person
(the owner) until someone else is explicitly onboarded. The procedures
below are the minimum that still work when one human is doing
everything.

## 1. Severity ladder

| Severity | Meaning | Response window |
|---|---|---|
| SEV-1 | Users cannot sign in, pay, or send messages at all. Payment capture is broken or double-charging. User data is at risk of loss. Public site serves 5xx for the majority of requests. | Begin within 15 minutes of detection. |
| SEV-2 | A core feature is broken for some users or all users on some path (e.g. live-media upload fails, status creator unresponsive). No data loss. | Begin within 1 hour. |
| SEV-3 | Non-core degradation (e.g. a secondary page shows a stale timestamp; an optional provider is misconfigured). Users can work around. | Next working session. |
| SEV-4 | Cosmetic / stale content. | Batched with the next planned work. |

Rate-limit alerts, dispatcher failures and `/api/ready` returning 503
are SEV-2 by default; escalate to SEV-1 only if they are preventing
sign-in or paid actions at the same time.

## 2. Detection — where signal comes from today

1. **`/api/health`** — liveness probe. 200 + JSON `{ok:true,service:"nx"}`
   every response or the process isn't running.
2. **`/api/ready`** — readiness probe. 200 when the required env
   (`NEX_SESSION_SECRET`, `NEX_PUBLIC_BASE_URL`) is present; 503
   otherwise. The body enumerates optional subsystems (Supabase, Stripe,
   R2, OTP dispatcher) with a `configured: boolean` flag each.
3. **Error-logger alerts** — see `src/lib/server/error-logger-alert.ts`
   and `error-logger-alert-dispatch.ts`. Dispatcher sends when a
   configured webhook URL is present; otherwise alerts are logged to
   stdout only.
4. **Stripe webhook deliveries** — Stripe dashboard shows failed
   deliveries. `billing_events` table (when Supabase is bound) is the
   idempotency log.
5. **Direct user report** — single-operator launch: a message or email
   from a user is a valid signal. Treat the first report as SEV-2
   until you can reproduce.

## 3. On-detection checklist (first 10 minutes)

1. Open `/api/ready` on the production host. Note which `required`
   flags are false and which `optional` subsystems report
   `configured: false`.
2. Open `/api/health` to confirm the process is at least running.
3. Check Cloudflare Workers logs for 5xx bursts (`wrangler tail` or
   dashboard).
4. Check Stripe dashboard for failed webhook deliveries in the last
   hour.
5. Open the latest deploy diff — most incidents follow the last
   deploy. Note the short SHA and the deploy time.

If the signal is a user report rather than a probe, try to reproduce
on your own session first — half the time the report describes a
device-local issue.

## 4. Stabilise — in this order

1. **Rollback first, diagnose second.** If the incident began within
   30 minutes of the last deploy and is user-visible, roll back before
   investigating. See `docs/operations/rollback.md`.
2. **Isolate the broken capability.** The readiness probe reports
   optional subsystems independently; the affected feature's own 503
   path should already fire when its subsystem is missing. If it
   doesn't, add a short "service temporarily unavailable" static
   response at the Worker layer rather than let the broken path
   return a 500 to every request.
3. **Communicate.** Post a one-line status to whatever customer
   channel exists (initially: pinned message on the home page or
   the owner's public Telegram). Don't speculate on cause until the
   incident is closed.

## 5. Diagnose — only after stabilisation

1. Pull the error-logger output since the deploy-before-last. Group
   by error code + path.
2. Reproduce in local dev against the JSON store first (fastest). If
   it doesn't repro locally and only hits production, look at env
   divergence next.
3. Walk the request chain: middleware → route handler → store call →
   external call. The readiness probe already shows which external
   calls are reachable; narrow from there.
4. If Supabase is involved, check project-ref + URL match (we throw
   on mismatch in `src/lib/supabase/env.ts` — if the process is
   serving at all, the ref matched at boot).

## 6. Resolve + record

1. Fix in a focused change; do not bundle unrelated work.
2. Add a regression test — unit test preferred, Playwright if the
   defect required a browser to see.
3. Deploy. Watch `/api/ready` + Cloudflare logs for 15 minutes
   before declaring resolved.
4. Write a short post-incident note in
   `docs/operations/post-incidents/<yyyy-mm-dd>-<slug>.md`:
   - What broke, when, how detected
   - Blast radius (users affected, data at risk)
   - Root cause
   - Fix + follow-ups
   Keep it under a page. The point is "would I remember next quarter,
   and would the next operator understand?"

## 7. Not in scope today

- 24/7 rotation coverage — single operator.
- Paging. There is no pager — detection is probe + user report.
- Status page. Pinned message serves until there is a second
  operator.
- Automated rollback. Rollback is a manual step in the runbook.

These gaps are intentional for a single-operator launch; they are
tracked on the launch register and will be filled when a second
operator joins.
