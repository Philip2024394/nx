# NEX Sponsorship Pricing & Creator Earnings — Research Study

Companion to `NEX-COMMERCIAL-ARCHITECTURE-v1.md` (r2, 2026-12-25).
Owner-authorised 2026-12-25 r3 as a research artefact only.

**Governance envelope.** This document is a pricing-model study for
owner review. It does not alter any sealed decision in the main
spec. It does not authorise implementation, migration, source edit,
commit, push, deployment, payment activation, legal engagement or
accounting engagement. The sealed 65 / 30 / 5 allocation of
`B = G − V − P` is treated as fixed input, not a design variable.

## 1. What this study is modelling

The owner's prior pricing memory (`project_nex_creator_sponsorship_early_bird_2026_12_22`)
sealed that **performance bands advance on verifiable metrics only**:
unique viewers, watch time, Shop clicks, enquiries, verified
purchases — and that likes / shares / comments **display** as
engagement but **must not** drive band advancement.

The owner's 2026-12-25 pricing message proposes a tiered advertiser
price structure anchored on an "interaction" count. Reconciling the
two gives the model below.

### 1.1 Proposed advertiser price curve (owner input, not sealed)

| Verified-interaction band | Advertiser price (headline, ex-VAT) |
|---|---|
| 0–99 | $20 |
| 100–199 | $25 |
| 200–299 | $30 |
| 300–399 | $35 |
| 400–499 | $40 |
| 500–599 | $45 |
| 600–699 | $50 |
| 700–799 | $55 |
| 800–899 | $60 |
| 900–999 | $65 |
| 1,000+ | $70 (open — review before sealing) |

Linear +$5 per 100 verified interactions. This is a proposed curve,
not an approved curve. Modelled through the 1,000-interaction
horizon as the owner requested.

### 1.2 Fixed inputs honoured in every scenario

- **Sealed 65 / 30 / 5 of `B = G − V − P`.** No variance across
  tier, status, promotional package or rate card (§A.1 invariant).
- **VAT added separately**, not deducted from the 65 / 30 / 5
  split. Advertiser's invoice reads "price + VAT".
- **Stripe / payment processing `P` is a pass-through.** NEX never
  retains `P`. Three scenarios modelled (S1 UK / S2 EEA / S3 Intl
  per spec §F.2.C).
- **Reserve `R` is an allocation rule, not authority to spend.** Q2
  reserve custody remains OPEN.
- **0 % commission on Hire** is unrelated and unchanged (§A.1 #7).

## 2. Open question that must be settled before sealing prices

The owner's message asks whether an "interaction" is a verified
like / comment / share / save, or a weighted engagement score.
There is a prior seal that bars the first reading.

### 2.1 The conflict

| Source | Says |
|---|---|
| **Sealed (2026-12-22)** Creator Sponsorship Early-Bird memory | *"Performance bands advance on VERIFIABLE metrics only — unique viewers + watch time + Shop clicks + enquiries + verified purchases. Likes / shares / comments DISPLAY as engagement but MUST NOT drive band advancement (anti-fake-engagement)."* |
| **Proposed (2026-12-25)** pricing message | *"should an interaction mean a verified like, comment, share or save, or should we define a weighted engagement score?"* |

The prior seal was defended on fraud grounds. Likes, generic
comments and shares are the cheapest and most heavily automated
signals in the social-ad ecosystem. Letting them drive campaign
price is the single largest known abuse surface.

### 2.2 Three reconciling options for owner decision

**Option I — keep the prior seal, define "interaction" as the
verified-metric set.**

"Interaction" = one of: unique viewer (deduped by device + account
+ session heuristic) · watch-time threshold crossed (e.g. ≥ 50 % of
clip or ≥ 5 s, whichever is less) · Shop click · enquiry · verified
purchase. Likes / comments / shares / saves remain display-only
engagement signals and never affect price.

Pro: directly reuses the already-sealed anti-fraud posture. Simple.
Con: a 0–99 interaction band is harder to cross than if likes
counted — most nano campaigns will stay in the lowest tier,
reducing creator upside.

**Option II — weighted engagement score, but only over the
verified set.**

Composite score, weighted so cheap-to-fake actions count for
nothing:

| Signal | Weight (illustrative) | Rationale |
|---|---|---|
| Unique viewer | 0.1 | Very cheap but still a floor |
| Watch-time threshold crossed | 0.3 | Needs real attention |
| Save | 0.5 | Intent signal, harder to automate at scale |
| Shop click | 1.0 | Intent signal, auditable server-side |
| Enquiry (via NEX Chat) | 2.0 | High-friction, identity-bound |
| Verified purchase | 5.0 | Conversion, strongest evidence |

Campaign tier advances when cumulative weighted score passes each
+100 threshold. Like / comment / share remain display-only.
"Save" is new on the list — the owner explicitly mentioned it;
it is a lower-fraud signal than a like because it is
account-persistent and visible in a saved-items log, so including
it does not re-open the anti-fraud concern.

Pro: preserves the seal (no like / share / comment weight) while
giving creators more band mobility for genuine audience actions.
Con: weights are themselves a judgement call that will need
periodic re-sealing.

**Option III — strict conversion-only count.**

"Interaction" = Shop click OR enquiry OR verified purchase only.
No view, no watch-time, no save.

Pro: hardest to fake; cleanest story to advertisers ("you only
tier up when someone actually acts").
Con: nano and micro creators will almost never cross 100
conversions on a single sponsorship. Pricing curve becomes
inaccessible for the audience segment this product serves.

**Recommendation for the owner's consideration:** Option II, with
the proviso that the weighting table be sealed as a separate
sub-decision, and with Option I as the safe fallback if the
weighting dispute cannot be closed quickly. Option III is too
punitive at the nano-creator entry point the owner wants to serve.

**Status: OPEN.** The rest of this study models Option II for
illustration; the arithmetic is identical for Option I if
weights are set to a flat 1 on the verified set.

## 3. Economic model — allocation arithmetic by band

### 3.1 Notation

- `G` — advertiser price, pre-VAT.
- `V` — VAT (passthrough, not in `B`).
- `P` — payment processing (passthrough, not in `B`).
- `B = G − V − P` — distributable base.
- `C_gross = 0.65 × B` — creator gross share, before any
  within-creator holdback `H` (holdback remains a proposal, not
  sealed).
- `N = 0.30 × B` — NEX share.
- `R = 0.05 × B` — reserve allocation.

### 3.2 Processing-cost scenarios (from spec §F.2.C)

| Scenario | Stripe fee model |
|---|---|
| S1 — UK domestic card, UK-based NEX | 1.5 % + £0.20 |
| S2 — EEA card, UK-based NEX | 2.5 % + £0.20 |
| S3 — International card | 3.25 % + £0.20 |

For the tables below, prices are modelled in GBP for processing
realism (Stripe UK quotes fees in GBP), with an explicit note that
the actual billing currency is tied to **Q22 NEX entity
jurisdiction**, which is OPEN. USD and EUR figures scale
proportionally; currency is not sealed.

Rounding method is **not yet sealed** (Q25 open; M1–M4 options at
spec §F.2.G). Figures below round half-up to two decimals for
presentation; genuine ledger-level reconciliation will depend on
the chosen method.

### 3.3 Full earnings table — S1 (UK), £ gross, ex-VAT

| Band | G | P (S1) | B | Creator 65 % | NEX 30 % | Reserve 5 % |
|---|---|---|---|---|---|---|
| 0–99 | £20.00 | £0.50 | £19.50 | £12.68 | £5.85 | £0.98 |
| 100–199 | £25.00 | £0.58 | £24.43 | £15.88 | £7.33 | £1.22 |
| 200–299 | £30.00 | £0.65 | £29.35 | £19.08 | £8.81 | £1.47 |
| 300–399 | £35.00 | £0.73 | £34.28 | £22.28 | £10.28 | £1.71 |
| 400–499 | £40.00 | £0.80 | £39.20 | £25.48 | £11.76 | £1.96 |
| 500–599 | £45.00 | £0.88 | £44.13 | £28.68 | £13.24 | £2.21 |
| 600–699 | £50.00 | £0.95 | £49.05 | £31.88 | £14.72 | £2.45 |
| 700–799 | £55.00 | £1.03 | £53.98 | £35.08 | £16.19 | £2.70 |
| 800–899 | £60.00 | £1.10 | £58.90 | £38.29 | £17.67 | £2.95 |
| 900–999 | £65.00 | £1.18 | £63.83 | £41.49 | £19.15 | £3.19 |
| 1,000+ | £70.00 | £1.25 | £68.75 | £44.69 | £20.63 | £3.44 |

Column sums within each row carry the standard ±£0.01 rounding
residual documented at §F.2.C of the spec.

### 3.4 Full earnings table — S2 (EEA), £ gross, ex-VAT

| Band | G | P (S2) | B | Creator 65 % | NEX 30 % | Reserve 5 % |
|---|---|---|---|---|---|---|
| 0–99 | £20.00 | £0.70 | £19.30 | £12.55 | £5.79 | £0.97 |
| 100–199 | £25.00 | £0.83 | £24.18 | £15.72 | £7.25 | £1.21 |
| 200–299 | £30.00 | £0.95 | £29.05 | £18.88 | £8.72 | £1.45 |
| 300–399 | £35.00 | £1.08 | £33.93 | £22.05 | £10.18 | £1.70 |
| 400–499 | £40.00 | £1.20 | £38.80 | £25.22 | £11.64 | £1.94 |
| 500–599 | £45.00 | £1.33 | £43.68 | £28.39 | £13.10 | £2.18 |
| 600–699 | £50.00 | £1.45 | £48.55 | £31.56 | £14.57 | £2.43 |
| 700–799 | £55.00 | £1.58 | £53.43 | £34.73 | £16.03 | £2.67 |
| 800–899 | £60.00 | £1.70 | £58.30 | £37.90 | £17.49 | £2.92 |
| 900–999 | £65.00 | £1.83 | £63.18 | £41.07 | £18.95 | £3.16 |
| 1,000+ | £70.00 | £1.95 | £68.05 | £44.23 | £20.42 | £3.40 |

### 3.5 Full earnings table — S3 (Intl), £ gross, ex-VAT

| Band | G | P (S3) | B | Creator 65 % | NEX 30 % | Reserve 5 % |
|---|---|---|---|---|---|---|
| 0–99 | £20.00 | £0.85 | £19.15 | £12.45 | £5.75 | £0.96 |
| 100–199 | £25.00 | £1.01 | £23.99 | £15.59 | £7.20 | £1.20 |
| 200–299 | £30.00 | £1.18 | £28.83 | £18.74 | £8.65 | £1.44 |
| 300–399 | £35.00 | £1.34 | £33.66 | £21.88 | £10.10 | £1.68 |
| 400–499 | £40.00 | £1.50 | £38.50 | £25.03 | £11.55 | £1.93 |
| 500–599 | £45.00 | £1.66 | £43.34 | £28.17 | £13.00 | £2.17 |
| 600–699 | £50.00 | £1.83 | £48.18 | £31.32 | £14.45 | £2.41 |
| 700–799 | £55.00 | £1.99 | £53.01 | £34.46 | £15.90 | £2.65 |
| 800–899 | £60.00 | £2.15 | £57.85 | £37.60 | £17.36 | £2.89 |
| 900–999 | £65.00 | £2.31 | £62.69 | £40.75 | £18.81 | £3.13 |
| 1,000+ | £70.00 | £2.48 | £67.53 | £43.89 | £20.26 | £3.38 |

### 3.6 VAT — shown separately, per sealed rule

Example: £30 band under S1, UK consumer advertiser, 20 % UK VAT.

| Line | £ |
|---|---|
| Creator sponsorship (ex-VAT) | 30.00 |
| UK VAT @ 20 % | 6.00 |
| Advertiser pays | 36.00 |

VAT is **not** in `B`. Allocation is still applied to `B = 29.35`
(S1 processing): creator £19.08 / NEX £8.81 / reserve £1.47. Where
the advertiser is B2B reverse-charge or outside scope, the VAT row
is zero but the `B` line is unchanged, so creator economics are
identical. This is the honest-disclosure requirement the owner
asked for — the advertiser invoice shows the full economics, not
a 65 % headline.

## 4. Guaranteed vs performance-reward model comparison

The owner asked specifically to examine **base payment plus
performance reward** as a second model. Both must keep the sealed
65 / 30 / 5 of `B` intact.

### 4.1 Model A — Engagement-tier bump under advertiser max cap

How it works.

1. Advertiser books at a chosen max cap (e.g. £45).
2. Campaign starts billed at the lowest tier (£20).
3. As verified weighted-engagement score crosses each +100
   threshold, the billed tier advances up to the booked cap.
4. On settlement, the advertiser is charged the final-reached
   tier, never above the cap. Allocation is applied to the final
   `B` under the sealed 65 / 30 / 5.
5. If engagement passes the cap tier, the extra engagement is
   *displayed* to both parties as "overperformance" but does not
   generate additional revenue. The creator may renegotiate for
   the next campaign.

Property: **honest, cap-bounded, no 65 / 30 / 5 variance**. Creator
earnings grow strictly monotonically with verified engagement, up
to the cap.

Edge case: if a campaign runs its full duration at the 0–99 tier,
the creator gets the £12–£13 share on a £20 campaign. The owner's
concern about "too little reason to participate" surfaces here.
This is a product-design reality, not a split problem — the floor
tier simply pays what it pays.

### 4.2 Model B — Base commitment plus performance credit

How it works.

1. Advertiser books at a fixed base (e.g. £25).
2. 65 / 30 / 5 of `B` applies immediately on settlement at the
   base.
3. If the campaign exceeds a pre-agreed verified-engagement
   threshold (e.g. 300 weighted interactions), a separate
   **performance credit** is charged to the advertiser as a
   second, distinct billable line item.
4. The performance credit is itself a sponsorship amount and is
   itself allocated 65 / 30 / 5 on its own `B`.
5. Advertiser's max cap governs the sum of base + credits.

Property: operationally almost identical to Model A for
single-campaign math; differs in *contract shape* — base is
guaranteed to the creator even if engagement is weak, giving the
nano creator a predictable floor without us having to stretch
the 0–99 tier higher.

The key difference the owner asked us to explore: **Model B gives
the creator a guaranteed minimum**. In Model A, if engagement
flops, the creator earns on the £20 floor. In Model B, the base
is set higher (say £25) and locked — if engagement then also
exceeds 300, there is an *additional* £20 credit charged, bringing
total to £45, allocated 65 / 30 / 5.

Illustrative, S1 UK processing:

| Scenario (Model B) | Base £25 | Performance credit | Total `G` | Total `B` | Creator |
|---|---|---|---|---|---|
| 0–99 verified weighted engagement | 25 | 0 | 25 | 24.43 | 15.88 |
| 300–399 (credit triggered) | 25 | 20 | 45 | 43.98 | 28.59 |
| 600–699 (further credit) | 25 | 40 | 65 | 63.83 | 41.49 |

Under Model B, the creator floor at a flop is £15.88 (vs £12.68
under Model A's £20 base). If the owner cares most about creator
predictability at the bottom, Model B is the better fit; if the
owner cares most about advertiser affordability at the bottom,
Model A is the better fit.

Both models preserve the sealed 65 / 30 / 5. Neither reallocates
NEX's share to creator bonuses, which would breach the
tier / status / promo / rate-card variance ban in §A.1.

### 4.3 What we must not do

Any scheme that pays "an extra 5 % to the creator from NEX's
share" or "the reserve tops up creator earnings when they hit a
threshold" violates the §A.1 invariant and / or the Q2 reserve
custody constraint and is barred unless re-sealed.

## 5. Fraud and artificial-interaction controls

The seal is clear: likes, comments, shares do not drive
tier advancement. The table in §2.2 Option II is deliberately
weighted to put value only on auditable server-side actions.
The study recommends layered controls:

- **Server-side only** — counts increment only on
  server-recorded events. No client-trust path.
- **Unique-viewer dedup** — `(viewer_account, device_fingerprint,
  session_cookie)` tuple. Deny re-counts within configurable
  window (e.g. 24 h).
- **Rate ceiling per account per campaign** — e.g. a single viewer
  contributes at most 1 view + 1 click + 1 enquiry + 1 purchase
  to the weighted score for any one campaign.
- **Shop-click auditability** — only clicks that reach the Shop
  product page server-side via the signed click handler count.
- **Enquiry = NEX Chat enquiry** — identity-bound, already covered
  by the Product Interest system. No off-platform enquiry counts.
- **Verified purchase = order confirmed server-side**. Chargeback
  or refund within campaign window rolls back the weighted
  contribution.
- **Bot-score gate** — accounts flagged above a configurable risk
  threshold contribute zero to weighted score. The flag itself
  stays private; the public banner shows the uncensored
  engagement count, with a separate "counted toward tier" number.
- **Creator self-engagement is zero-weight** — a creator viewing
  / clicking / enquiring on their own sponsored product never
  contributes to tier advancement.

None of this alters the sealed 65 / 30 / 5 allocation; it
constrains which events are eligible to move the band.

## 6. Advertiser max-budget protection

Owner-stated requirement: advertiser knows the maximum spend in
advance. Study recommends:

- **Max cap is mandatory at booking.** No uncapped campaigns in
  the entry product.
- **Pre-authorised, charged at settle.** Stripe pre-auth or hold
  for the max cap at booking; final charge at campaign end at
  the actually-reached tier. Difference is released.
  (Pre-auth mechanics are a payment-architecture concern tied to
  the broader Stripe-Indonesia blocker; direction only, not
  activation.)
- **Mid-campaign cap raise.** Explicit optional action requiring
  advertiser re-confirmation. Never automatic.
- **Mid-campaign cap lower.** Permitted only if the next tier has
  not already been reached — otherwise the already-earned amount
  stands.
- **Overperformance display.** If the campaign exceeds the capped
  tier, both parties see "campaign reached 620 weighted
  interactions (billed to cap at 500–599 tier)". No creator
  entitlement to the uncharged band.

## 7. Does a nano creator actually earn enough to participate?

Smallest band only, S1 UK, ex-VAT:

- `G = £20`, `B = £19.50`, creator gross = **£12.68**.

Comparison against the 2026 market signals the owner cited:

- Meltwater nano-creator indicative range: **$20–$100 per IG post,
  $5–$50 per TikTok post**.
- HypeAuditor nano-creator sample estimate: **IG ≈ $40, TikTok ≈ $35
  per post**.

The NEX £12.68 creator floor sits **below the mid-point** of those
ranges. That is consistent with:

- Smaller sponsorship footprint (one shelf slot, not a full
  content brief).
- Entry-tier design for a nano audience that may itself be
  pre-monetisation.
- Compensated by progression up to £44.69 (S1, 1,000+ tier) as
  verified engagement grows.

Finding: **the 0–99 band creator floor is competitive but not
generous**. Three mitigations for the owner to consider:

1. **Model B baseline raise.** Choose Model B with a £25 base
   floor, so no campaign ever pays a creator less than
   £15.88 (S1) regardless of engagement.
2. **Band curve re-shape.** Instead of linear +£5 per 100,
   front-load the curve: 0–99 £20, 100–199 £30, 200–299 £38,
   300–399 £45 … This pays nano creators more at entry and flattens
   at the top. Does not touch 65 / 30 / 5.
3. **Keep the linear curve, but require a minimum campaign
   length that gives the creator more posts for the price.**
   Volume compensation, not rate compensation.

Options 1 and 2 are the most direct answer to the owner's
"creators should have genuine incentive" principle.

## 8. Items that must be sealed before pricing can be sealed

Compiled from this study and the spec's §F.8:

| # | Decision | Source |
|---|---|---|
| P1 | Interaction definition (Option I / II / III at §2.2 above) | Study §2 |
| P2 | Weighting table for Option II (if chosen) | Study §2.2 |
| P3 | Model A vs Model B as the entry product | Study §4 |
| P4 | Band curve shape — linear, front-loaded, or other | Study §7 |
| P5 | Advertiser cap is mandatory vs optional | Study §6 |
| P6 | Overperformance display wording | Study §6 |
| P7 | Fraud ceiling parameters (rate caps, windows) | Study §5 |
| Q22 | NEX entity jurisdiction — drives currency + processing regime | Spec §F.2.B |
| Q25 | Deterministic rounding method M1 / M2 / M3 / M4 | Spec §F.2.G |
| Q2 | Reserve custody structure — R cannot be spent until sealed | Spec §F.2.E |
| Q11 | Tax posture — UK VAT, OSS, IOSS registrations | Spec §E.6 |

Nothing in this study authorises collection of a single real
pound, euro or dollar of sponsorship money. Demo-only flows
remain demo-only until Q2 and the associated legal / accounting
engagements are sealed.

## 9. Preserved blockers (not resolved by this study)

- **B1 — reserve custody structure (Q2)** still unsealed.
- **B2 — tax registration posture (Q11 / Q22 / Q24)** still
  unsealed.
- **B3 — NEX entity jurisdiction (Q22)** still unset; this study
  used GBP only as a convenience.
- **B4 — Stripe-Indonesia restriction** — binds IDR activation;
  pricing-study currency choice does not fix it.
- **B6 — rounding method (Q25)** unselected; tables above carry
  ±£0.01 residuals.
- **B7 — holdback H policy** still proposal-stage; this study
  reports `C_gross` only.
- **B13 / B14 — no legal or accountancy engagement authorised.**

Claude B's DISPUTED / UNVERIFIED / MISSING findings are not
addressed here; they remain open per r2.

## 10. Recommended next step

1. Owner reviews §2.2 and settles P1 (interaction definition).
2. Owner reviews §4 and selects Model A or Model B for entry.
3. Owner reviews §7 and chooses band curve shape (linear vs
   front-loaded).
4. Owner authorises a re-sealed sponsorship pricing block to
   be inserted into the main spec under the governance rules of
   r2 — same as any other owner-sealed change.
5. Implementation authority stays withheld. Payment activation
   stays blocked until Q2 is sealed and legal / accounting are
   engaged.

End of study.
