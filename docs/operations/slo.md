# NX Service Level Objectives

Owner-sealed draft, 2026-12-29. These SLOs describe the service the
NX app commits to delivering at limited launch. They are measurable
from signals that already exist (Cloudflare Workers metrics, Stripe
delivery dashboard, probe responses).

**Caveat.** At a single-operator launch, these are targets, not
contractual guarantees. Breaches drive the incident ladder; they do
not trigger external compensation. When paid tiers go GA, these
numbers will be re-examined and promoted to customer-facing commitments.

## 1. Headline targets

| Category | Objective | Window | Measurement source |
|---|---|---|---|
| Availability (app) | 99.5% of GET `/` requests return 2xx or a planned maintenance page | rolling 30 days | Cloudflare Workers analytics |
| Liveness (process) | `/api/health` returns 200 within 500 ms, 99.9% | rolling 30 days | external probe |
| Readiness (required config) | `/api/ready` returns 200 when `required` is complete, 99.9% | rolling 30 days | external probe |
| Latency (web page TTFB) | p95 under 800 ms | rolling 7 days | Cloudflare Workers analytics |
| Latency (API) | p95 under 400 ms for `/api/*` excluding uploads | rolling 7 days | Cloudflare Workers analytics |
| Error rate (API) | <0.5% of `/api/*` requests return 5xx | rolling 7 days | Cloudflare Workers analytics |
| Message delivery | 99% of POST `/api/messages` complete within 5 s and persist | rolling 7 days | server logs; evidence lives in message row's `createdAt` |
| Stripe webhook ingest | 100% of signed webhooks are idempotently processed within 2 retries | lifetime | `billing_events` table (when Supabase bound) + Stripe dashboard |
| Data durability (JSON store) | 0 bytes of committed user-row writes lost between daily backups | always | backup presence verified daily; restore test quarterly |

## 2. Error budgets

For each SLO expressed as a percentage, the **error budget** is the
complement:

- 99.5% availability ⇒ budget 0.5% ⇒ ~3.6 hours per 30 days
- 99.9% liveness ⇒ budget 0.1% ⇒ ~43 minutes per 30 days
- 99% message delivery ⇒ budget 1% of attempts

Budget-depleted response:

- 25% of the budget consumed in the first week: review the last
  deploy and the readiness map before any further deploy.
- 50% consumed: freeze non-critical deploys until the trend turns.
- 100% consumed: freeze all deploys; focus entirely on bringing the
  affected SLO back inside target before anything else ships.

## 3. What is explicitly OUT of the SLO today

- **Live-media upload success** has no SLO yet — the upload path has
  been built but not stressed in production. Set one after the first
  30 days of real traffic.
- **R2 object retrieval latency** depends on Cloudflare's own CDN
  behaviour; measured on first-hit, not cached.
- **Email OTP delivery** depends on the configured dispatcher's SLA;
  any SLO here is a passthrough and will be stated against the
  provider's advertised numbers once a provider is chosen.

## 4. Measuring

For the limited launch:

- Availability, latency, error rate — read from the Cloudflare
  Workers analytics tab weekly.
- Liveness / readiness — a lightweight external probe hitting
  `/api/health` and `/api/ready` every minute, writing a 24-hour
  rolling log. (At the single-operator stage, a free uptime
  monitor on both URLs is sufficient; promote to a dedicated
  observability stack when the user base justifies the cost.)
- Message delivery — sampled by inspecting message rows against
  their webhook / inbox arrival time. No automated collector yet;
  if a user reports a delay, check the sample before deflecting.

## 5. Review cadence

- Weekly: skim the Cloudflare analytics tab and note any single
  SLO that spent >25% of its budget. No ceremony needed below
  that bar.
- Monthly: full rolling-30-day read of every SLO in §1; update
  the launch-readiness register section for whichever workstream
  owns the breach.
- Quarterly: restore a backup to a clean environment and verify
  the restored store boots. (Pairs with the backup runbook.)
