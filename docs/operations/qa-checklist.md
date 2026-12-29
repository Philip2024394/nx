# NX Pre-Deploy QA Checklist

Owner-sealed draft, 2026-12-29. A single-page checklist to run before
every deploy. Not a substitute for the test suite — a human-eye
cross-check that the test suite cannot do.

## 1. Branch state

- [ ] Working tree is clean (`git status`) OR the only unstaged
  changes are ones you are deliberately not shipping this deploy.
- [ ] Branch is on top of the intended base (usually `main`), or
  rebased cleanly if a feature branch.
- [ ] No merge conflict markers anywhere (`git grep '<<<<<<<'`
  returns nothing).

## 2. Automated checks

Run these in order. Each must be green.

- [ ] `pnpm typecheck` — no errors.
- [ ] `pnpm lint` — no new warnings in files you touched (zero
  warnings overall is the goal; regressions only by exception).
- [ ] `pnpm test` — unit tests pass end-to-end. The count should
  match the number of files listed in the `test` script in
  `package.json`; any skipped file is deliberate.
- [ ] `pnpm build` — production build exits 0. The emitted page
  count and dynamic-vs-static split should not have changed
  unexpectedly (compare to the previous deploy's build output).
- [ ] `PLAYWRIGHT_START_WEB_SERVER=1 pnpm e2e` — end-to-end suite
  passes on a fresh `pnpm dev` server. Playwright report attached
  to the deploy notes if any test retried.

## 3. Human smoke test — on the running dev server

Spin up `pnpm dev` (port 3000) and walk through:

- [ ] Open `/` — home renders, no console errors.
- [ ] Open `/api/health` — 200, body contains `ok:true` and
  `service:"nx"`.
- [ ] Open `/api/ready` — 200 if required env is set, 503 if not;
  body includes the `optional` map with Supabase, Stripe, R2 and
  OTP dispatcher subsystems.
- [ ] Sign in as a guest (any route that mints a session; check
  that `nex_sid` cookie is set with HttpOnly + SameSite=Lax).
- [ ] Send a message end-to-end: compose, send, verify it appears
  in `/inbox` for both parties.
- [ ] Open a product on `/[slug]` and add to basket.
- [ ] Open a status item; verify media loads.

If any step fails, the deploy does not go.

## 4. Env-var cross-check

Compare the production secret store against
`docs/sandbox-supabase-requirements.md` and the readiness probe:

- [ ] `NEX_SESSION_SECRET` set (not the CI placeholder).
- [ ] `NEX_PUBLIC_BASE_URL` set to the production URL.
- [ ] `NEX_SUPABASE_URL` + `NEX_SUPABASE_ANON_KEY` +
  `NEX_SUPABASE_PROJECT_REF` all set OR all absent (never two of
  three — env.ts throws on mismatch, but readiness will flag it).
- [ ] If Stripe is live: `NEX_ALLOW_STRIPE_LIVE=1` AND
  `NEX_STRIPE_SECRET_KEY` begins `sk_live_` AND the webhook
  secret is the live-mode secret, not test.
- [ ] R2 credentials complete if live-media uploads are enabled.
- [ ] OTP dispatcher configured (provider + api_key + from) if
  claim flow is enabled.

## 5. Deploy

- [ ] Deploy notes written — a one-liner naming what shipped and
  the short SHA.
- [ ] Deploy executed via the usual route (Cloudflare Workers via
  `opennextjs-cloudflare`).
- [ ] `/api/health` + `/api/ready` on production both 200 within
  60 seconds of deploy completion.
- [ ] Smoke sign-in on production from an actual device (not the
  office network).

## 6. Rollback-ready

Before closing the deploy window:

- [ ] Previous deploy's SHA is noted and still retained in the
  Cloudflare dashboard (visible under Deployments).
- [ ] No migration was applied to Supabase as part of this deploy
  without separate owner authorisation (migrations are not
  coupled to deploy today).

## 7. First-24h watch

Over the 24 hours after deploy:

- [ ] Skim `/api/ready` at least twice.
- [ ] Skim Cloudflare Workers analytics for 5xx bursts.
- [ ] Skim Stripe dashboard if payment surface changed.
- [ ] Any SEV-2 or above: follow
  `docs/operations/incident-response.md`.

## 8. Not part of QA (recorded elsewhere)

- Backup restore test — quarterly, per `docs/backup-runbook.md`.
- SLO review — monthly, per `docs/operations/slo.md`.
- Post-incident notes — on-incident, per
  `docs/operations/incident-response.md` §6.
