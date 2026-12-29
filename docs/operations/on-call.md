# NX On-Call

Owner-sealed draft, 2026-12-29. Honest about the current shape of
on-call: one person, best-effort, defined business hours. The point
of this document is to make the limits visible and to set up a clean
onboarding path when a second operator joins.

## 1. Today's rotation

- **Primary:** Owner (Philip).
- **Secondary:** none.
- **Window:** best-effort during the owner's working hours in the
  owner's timezone. Outside those hours, probes still run but there
  is no committed human response time.
- **Escalation:** none internal. Cloudflare and Stripe support are
  the only external escalation paths.

This is recorded explicitly so that the launch register, public
status wording, and customer-facing copy stay consistent with
reality rather than implying 24/7 coverage.

## 2. Pager (or lack of)

- No paging system is configured. Detection relies on:
  - `/api/health` + `/api/ready` external probes writing to a free
    uptime monitor.
  - Stripe dashboard email alerts for failed webhook deliveries.
  - Direct user report via the pinned contact channel.
- Because no pager wakes anyone up, SEV-1 at 03:00 local does not
  get touched until the primary wakes up. The product wording for
  customers must not promise otherwise.

## 3. Handoff (future state)

When a second operator joins:

1. Formalise the rotation: primary / secondary / week-on-call.
2. Share the operational channel: Cloudflare account, Stripe
   webhook signing secret rotation schedule, Supabase project
   dashboard, R2 bucket, the single-operator backup runbook.
3. Add a shared on-call notes document (not just the primary's
   memory) — one line per incident, hot-linked to the post-incident
   write-up.
4. Add a shared pager — the cheapest option that gets a human's
   phone to buzz for SEV-1 is fine. The point is "someone is
   obliged to wake up," not feature-rich alerting.

## 4. Preconditions before promoting on-call beyond the primary

- Stripe live mode has been enabled (`NEX_ALLOW_STRIPE_LIVE=1` is a
  per-deploy gate; without it, the secondary cannot test a real
  payment incident without the primary granting access).
- Supabase project credentials are shareable — today they are
  only in the owner's secret store.
- Written agreement on what the secondary IS and IS NOT authorised
  to do in production (rollback: yes; apply migration: no; change
  env: no).
- The incident-response runbook has been walked through by the
  secondary at least once on a non-production copy.

Until these are in place, any attempt to add a second operator
without the owner's sign-off adds a security gap, not coverage.

## 5. What the on-call actually does

When the current on-call (the owner) begins a shift:

1. Check `/api/ready` returns 200 with the expected `optional` map.
2. Check the overnight log for any 5xx bursts.
3. Check Stripe dashboard for failed webhooks since the last shift.
4. Skim user-report channel for anything that looks like an
   outage, not a feature request.

Shift-end (or shift-stop at end of working window):

1. Log any incidents handled in the post-incident folder.
2. Leave an "open items" note in the launch-register if any
   investigation is still in flight.

## 6. Mapping to severity ladder

See `docs/operations/incident-response.md` §1. The ladder's response
windows are **best-effort** against §1 of this document. The
operational commitments to customers are the SLOs in
`docs/operations/slo.md`, not the on-call windows — a SEV-1 at 03:00
still counts against the SLO even though no human is on duty.
