# NEX Cloudflare Workers deployment runbook

Status: **BUILT, NOT DEPLOYED.** The code and config in this repository
are ready for a Cloudflare Workers deployment via the OpenNext adapter,
but no actual deploy has been performed. Running the steps below
requires owner authorisation (it creates a public URL, binds real
secrets, and makes NEX reachable on the internet).

Adapter note (2026-12-28): the previous `@cloudflare/next-on-pages`
adapter was deprecated upstream; this runbook was switched to
`@opennextjs/cloudflare` the same day. Any scripts or memos that still
reference `next-on-pages` are stale.

---

## 1. One-time setup (owner-authorised)

```bash
# From D:/nx
pnpm add -D wrangler @opennextjs/cloudflare
npx wrangler login                         # opens browser; signs into
                                           # the owner's Cloudflare account
npx wrangler pages project create nex      # creates the Pages project
```

## 2. Secrets (never committed)

Every required variable listed in `.env.example` must be set through
`wrangler pages secret put` (or the Cloudflare dashboard). The preflight
test in `scripts/preflight-env.test.ts` enumerates the complete list.
Set at least:

```bash
npx wrangler pages secret put NEX_SESSION_SECRET
npx wrangler pages secret put NEX_SUPABASE_URL
npx wrangler pages secret put NEX_SUPABASE_PROJECT_REF
npx wrangler pages secret put NEX_SUPABASE_ANON_KEY
npx wrangler pages secret put NEX_SUPABASE_SERVICE_ROLE
npx wrangler pages secret put NEX_VAULT_PIN_PEPPER
npx wrangler pages secret put NEX_STRIPE_SECRET_KEY
npx wrangler pages secret put NEX_STRIPE_WEBHOOK_SECRET
# For each catalogue price id you want enabled:
npx wrangler pages secret put NEX_STRIPE_PRICE_BUSINESS_EUR
```

Each `secret put` prompts for the value on stdin — it is never
displayed, logged, or written to the repo.

## 3. Build + deploy

```bash
# Local preflight — refuses to continue if any required env is missing
node --test scripts/preflight-env.test.ts

# Build + deploy (OpenNext for Cloudflare)
npx @opennextjs/cloudflare build
npx wrangler deploy
```

Preview deploys land at `https://<branch>.nex.pages.dev`. The owner
promotes a preview to production via the Cloudflare dashboard.

## 4. Route check

After deploy, hit these endpoints and expect `200` (or documented
non-200):

| Route | Expected |
|---|---|
| `GET /` | 200 (welcome) |
| `GET /vault` | 200 (locked state) |
| `GET /api/translator/status` | 200 `{state: "inactive", …}` |
| `POST /api/billing/stripe/webhook` with no signature | 400 `{error: "missing_signature"}` |
| `GET /manifest.webmanifest` | 200, content-type `application/manifest+json` |

## 5. Rollback

```bash
npx wrangler pages deployment list --project-name=nex
npx wrangler pages deployment tail --project-name=nex   # live logs
# Promote a prior deployment via the dashboard; wrangler does not yet
# have a first-class "promote" verb for Pages.
```

---

## Gate: production deploy

Do not run the deploy until **all** of the following are green:

- `pnpm test` — unit tests pass
- `pnpm typecheck` — clean
- `pnpm lint` — no new errors
- `node --test scripts/preflight-env.test.ts` — all required vars set
- `migrations/0006_rls_lockdown.sql` applied to the canonical NX Supabase
  project (`yhjbhovxzjpfsdktqenb`, sealed in `CLAUDE.md` § 8.a).
  **DO NOT apply any migration against `ijvqdvsvwtwxzcqmoqit` — that is
  the nexapp production project and is blocked for NX per § 8.b.**
- `migrations/0007_error_log.sql` applied
- A fresh backup taken and verified (`scripts/supabase-backup.sh`,
  `scripts/supabase-restore-verify.sh`)
