# NEX Sponsorship Pricing Study — Independent Challenge

Independent audit of `SPONSORSHIP-PRICING-STUDY.md` (2026-12-25).
Owner-authorised 2026-12-25 r4 as a research artefact only.

**Governance envelope.** Research-only. Does not amend any sealed
decision in the main spec. Does not grant implementation
authority. Does not authorise migrations, source edits, commits,
pushes, deployment, payment activation, legal engagement or
accounting engagement. Sealed 65 / 30 / 5 of `B = G − V − P`
remains fixed input. The 2026-12-22 Creator Sponsorship
Early-Bird seal — likes / shares / comments display-only, bands
driven by **unique viewers + watch time + Shop clicks + enquiries
+ verified purchases** — remains authoritative.

## 1. Direct correction to the pricing study

The study's §2.2 Option II is **mislabelled**. I called it a
seal-preserving option. It is not.

The 2026-12-22 seal lists exactly these five measurement signals:

1. Unique viewers
2. Watch time
3. Shop clicks
4. Enquiries
5. Verified purchases

My Option II added a sixth — **save** — at weight 0.5. That is an
amendment to the sealed measurement set, not a preservation of
it. Adding "save" quietly under the banner of "preserving the
seal" is the exact pattern the owner has told me not to do.

### 1.1 Corrected option matrix

| Option | What counts | Weighting | Seal effect |
|---|---|---|---|
| **I** | Five sealed signals only | Flat 1.0 each | **Preserves** the 2026-12-22 seal exactly |
| **II′** (corrected) | Five sealed signals only | Weighted (to be evidenced) | **Preserves** signal list; **proposes** weights as a separate new decision |
| **III** | Shop click + enquiry + verified purchase only | Flat 1.0 each | **Amendment** — removes unique viewers and watch time from the set |
| **IV** | Five sealed signals + save | Weighted | **Amendment** — adds save to the sealed set |

The pricing study's original "Option II" is Option IV in this
corrected matrix. Do not approve it under the Option II label.

### 1.2 Recommendation for owner decision

- **Option I** is the only unamended path. Use this as the safe
  baseline.
- **Option II′** is the narrowest amendment — it keeps the sealed
  signal list intact and only proposes a weighting table over it.
  Weights still require their own evidence and seal (see §3).
- **Option IV (with save)** is a deliberate extension of the
  sealed measurement set. If the owner wants save counted, that
  needs its own explicit seal with the anti-fraud argument
  documented, not a quiet rebranding.
- **Option III** is the most fraud-resistant but, as the owner
  noted, likely too restrictive for the nano-creator entry point.

## 2. Measurement-rule gap — unique viewers and watch time need
dedup specifications before they can count

The owner is correct: "unique viewers and watch time must not
accidentally reward the same viewer multiple times without a
defined measurement rule."

### 2.1 Required dedup rules (to be sealed)

| Signal | Proposed rule | Why |
|---|---|---|
| Unique viewer | 1 per `(viewer_account, campaign)` for the campaign's lifetime; `viewer_account` keyed on NEX account ID, not device | Account-level makes multi-device same-user attempts collapse to one count |
| Watch time | 1 threshold crossing per `(viewer_account, campaign)` for the campaign's lifetime; threshold = min(50 % of clip duration, 5 s) | Threshold is attention-proof; re-watch does not re-count |
| Shop click | 1 per `(viewer_account, campaign)` for the campaign's lifetime | Multiple clicks by the same account cannot escalate the tier |
| Enquiry | 1 per `(viewer_account, campaign)` for the campaign's lifetime; enquiry = NEX Chat enquiry attached to the sponsored product | Attached product ID is server-side evidence; identity-bound |
| Verified purchase | Each distinct purchase of the sponsored product counts, but `(viewer_account, campaign)` purchases cap at a configurable N (e.g. 3) | Repeat purchases happen; infinite counts of one viewer do not |

### 2.2 Anti-abuse ceilings (also to be sealed)

- **Creator self-engagement = 0** across all five signals.
- **Risk-flagged accounts = 0** contribution, flagged privately.
- **IP / device fingerprint reuse** above threshold → downgraded
  to 0, with manual review path.
- **Chargeback / refund** within campaign window rolls the
  verified-purchase contribution back off the tier.

None of §2 changes the sealed 65 / 30 / 5. It specifies
operational rules for what is already sealed.

## 3. Are the proposed weights evidenced?

No. The study used 0.1 / 0.3 / 1.0 / 2.0 / 5.0 (plus 0.5 for the
disputed "save"). Those numbers were commercial intuition dressed
as a table. The owner is right to demand evidence before sealing.

### 3.1 Sensitivity test — four candidate weight sets, Option II′

Scoring a hypothetical campaign that received:

- 800 unique viewers (dedup'd per §2.1)
- 400 watch-time threshold crossings
- 60 Shop clicks
- 8 enquiries
- 2 verified purchases

| Weight set | Unique viewer | Watch time | Shop click | Enquiry | Verified purchase | Score | Tier reached |
|---|---|---|---|---|---|---|---|
| W-A: flat `1,1,1,1,1` | 1 | 1 | 1 | 1 | 1 | 1,270 | 1,000+ |
| W-B: ordinal `1,2,3,4,5` | 1 | 2 | 3 | 4 | 5 | 2,022 | 1,000+ |
| W-C: intuition `0.1,0.3,1,2,5` | 0.1 | 0.3 | 1 | 2 | 5 | 286 | 200–299 |
| W-D: conversion-centric `0,0,1,2,5` | 0 | 0 | 1 | 2 | 5 | 86 | 0–99 |

Observations.

- **The chosen weight set can move the same campaign across
  nearly the full band curve.** Flat weighting puts this creator
  at the top band; conversion-centric drops them to the bottom.
  This is why the owner's challenge is correct: weights are not a
  detail, they are the pricing model.
- **W-A (flat)** is simplest but reward-inflationary — viewers
  are cheap to generate, even with dedup. A campaign with 1,000
  unique viewers but zero conversions would tier at 1,000+.
  Advertisers would reject this as mis-aligned.
- **W-B (ordinal)** is defensible on an "attention has value,
  intent has more, conversion has most" argument but has no
  external evidence anchor.
- **W-C (the study's original)** sits between W-A and W-D but
  cannot be defended beyond commercial feel.
- **W-D (conversion-centric)** collapses to something close to
  Option III and reproduces its nano-creator problem.

### 3.2 What a defensible weight-setting process looks like

- **Benchmark against industry CTR / enquiry / conversion
  baselines** for relevant product category (e-com nano
  sponsorships). Public sources: Meltwater, HypeAuditor,
  Influencer Marketing Hub, Later, Shopify partner reports.
  Build a published rationale per weight.
- **Shadow-run on demo campaigns** before sealing. The r2 spec
  already forbids real-money activation; demo campaigns can
  surface how the curve behaves on synthetic engagement data.
- **Owner-sealed re-review cadence.** e.g. revisit weights after
  the first 50 real campaigns, to adjust against observed
  verifiable fraud rate.
- **Sensitivity bounds published in the advertiser-facing
  explainer** so advertisers understand what moves tiers.

### 3.3 Interim recommendation

Do not seal a weight table in this study. Either (a) seal Option
I flat weighting as the launch product (simplest, defensible,
revisit after 50 campaigns), or (b) hold Option II′ open until
weights can be evidenced per §3.2.

## 4. Realistic creator personas — small / medium / large

The study did not model creators; only campaign tiers. Adding the
missing dimension.

Assumptions below are illustrative and should be replaced with
measured data as soon as any is available.

### 4.1 Persona assumptions

| Persona | Followers | Realistic reach per sponsored post | Verifiable engagement rate on sponsored content (upper estimate) |
|---|---|---|---|
| Small (nano) | 500 | 150 (30 %) | 4 % → ~6 Shop clicks, ~1 enquiry, 0 purchases typical |
| Medium (micro) | 5,000 | 1,000 (20 %) | 3 % → ~30 Shop clicks, ~5 enquiries, ~1 purchase typical |
| Large | 50,000 | 7,500 (15 %) | 1.5 % → ~112 Shop clicks, ~15 enquiries, ~3 purchases typical |

Reach decays with scale (standard observation across major
platforms). Engagement rate also decays. Both are intentionally
conservative.

### 4.2 Projected 7-day campaign results — Option I (flat, five sealed signals)

| Persona | Unique viewers | Watch-time crosses | Shop clicks | Enquiries | Verified purchases | Flat total | Tier reached | Advertiser £ | Creator £ (S1) |
|---|---|---|---|---|---|---|---|---|---|
| Small | 150 | 80 | 6 | 1 | 0 | 237 | 200–299 | 30 | 19.08 |
| Medium | 1,000 | 500 | 30 | 5 | 1 | 1,536 | 1,000+ | 70 | 44.69 |
| Large | 7,500 | 4,000 | 112 | 15 | 3 | 11,630 | 1,000+ (+) | 70 (capped) | 44.69 |

Small observations.

- **Nano creators reach ~200 band**, not the 0–99 band the study
  worried about. This materially improves the nano picture
  under Option I flat.
- **Medium and large creators both top out at 1,000+.** The band
  curve runs out of headroom at large scale. If the owner wants
  large creators to earn more than £44.69 per campaign, the
  curve needs to extend past 1,000+, or Model B's base must
  scale with creator size.
- **Large creators deliver 10× the medium-creator value** (by
  flat score) but earn the same, because the curve caps. This is
  a credible advertiser bargain but a weak creator incentive at
  scale.

### 4.3 Projected 7-day campaign results — Option II′ with W-C weights

| Persona | Score | Tier reached | Advertiser £ | Creator £ (S1) |
|---|---|---|---|---|
| Small | `150·0.1 + 80·0.3 + 6·1 + 1·2 + 0·5 = 47` | 0–99 | 20 | 12.68 |
| Medium | `1000·0.1 + 500·0.3 + 30·1 + 5·2 + 1·5 = 295` | 200–299 | 30 | 19.08 |
| Large | `7500·0.1 + 4000·0.3 + 112·1 + 15·2 + 3·5 = 2107` | 1,000+ | 70 | 44.69 |

Observation: **W-C weights push the nano creator down into the
0–99 band** that the study said was uncompetitive. This is
exactly the opposite of what Option II′ was supposed to achieve.
The weight set punishes the audience the owner wants to serve.

### 4.4 Interim finding

**Option I flat scoring produces more defensible creator
economics than the study's proposed W-C weighting.** W-C was
calibrated on commercial feel and does not survive persona
modelling. If weights are to be used, they need evidence and
likely need to be *less* conversion-heavy than W-C — closer to
W-A or W-B.

## 5. Does the lowest campaign payment justify the work?

### 5.1 Minimum deliverables per campaign (implied, not sealed)

Based on comparable nano-sponsorship norms, one sponsored
campaign involves roughly:

- 1 original sponsored post (video or image)
- Light editing / caption writing (~30 min)
- Monitoring and replying to comments for the campaign window
  (~30 min across 7 days)
- A Shop link in bio or caption, maintained
- Maybe one "reminder" post

Estimated unpaid time cost: **1–2 hours**.

### 5.2 Pay-per-hour view

| Band / Model | Creator £ S1 | Est. hours | £/hour |
|---|---|---|---|
| 0–99 (Option IV, Model A, £20) | 12.68 | 1.5 | 8.45 |
| 0–99 (Option IV, Model B £25 base) | 15.88 | 1.5 | 10.59 |
| 200–299 (Option I, Model A, £30) | 19.08 | 1.5 | 12.72 |
| 1,000+ (£70) | 44.69 | 1.5 | 29.79 |

**UK National Living Wage 2026 ≈ £11.44/hr.** At the 0–99 band
under Model A, creator pay-per-hour falls **below National Living
Wage** — this is the hard floor concern the owner flagged.

### 5.3 Remediation options (none change the split)

- **Model B with £25 base** lifts 0–99 creators above Living Wage
  at the assumed 1.5-hour load.
- **Collapse 0–99 and 100–199 into a single 0–199 tier priced at
  £25** removes the under-100 edge case entirely. Creators
  always clear Living Wage.
- **Band curve re-shape to front-load** (0–99 £25, 100–199 £35,
  200–299 £42, 300–399 £48, 400–499 £53 …) gives nano creators
  more upside without touching the sealed split.

Important note: **reach decays with creator size, but expected
hours of work do not scale as fast.** A large creator spends
perhaps 2–3 hours on a campaign. At £44.69 for 2.5 hours, that is
£17.88/hr — comfortably above Living Wage, but still below the
£60–£100/hr that mid-tier agency rates imply. This is a product
positioning truth: NEX is building a tool for nano / micro, not
for mid-tier agency clients.

## 6. Model A vs Model B head-to-head on identical scenarios

The study compared the models in principle. Here they are
compared on identical persona outcomes.

Advertiser cap: £45 for all scenarios. Scoring: Option I flat.
Processing: S1.

| Persona | Flat total | Model A — tier billed | Model A — creator £ | Model B base £25 — creator £ if credit triggers at 300 | Model B — total `G` | Model B — creator £ |
|---|---|---|---|---|---|---|
| Small (237) | 237 | 200–299 → £30 | 19.08 | (no credit, below 300) | 25 | 15.88 |
| Medium (1,536) | 1,536 | capped at £45 → 400–499 | 25.48 | base £25 + credit (£20 at 300+) → £45 | 45 | 28.68 |
| Large (11,630) | 11,630 | capped at £45 | 25.48 | base £25 + credit £20 | 45 | 28.68 |

Observations.

- **Small persona: Model A beats Model B by £3.20**, because the
  200–299 tier hit (£30) exceeds the Model B fixed base (£25).
  Model B underpays creators whose campaigns do well in the
  nano range.
- **Medium / Large persona: Model B beats Model A by £3.20** at
  the same cap, because Model B re-bases the cap distribution.
  (Values are coincidentally symmetric here due to flat 65 /
  30 / 5 math.)
- **Advertiser cap is never exceeded** in either model: £45
  billed exactly when engagement is strong, less when weak.
  Verified.
- **Model B provides a guaranteed floor**: creators always get at
  least £15.88 S1 even on a flop (zero interactions). Model A
  floor is £12.68 S1 at the 0–99 tier.

### 6.1 Verdict on Model A vs Model B

Model A rewards performance more faithfully in the nano band.
Model B provides a higher floor, better for creator
participation, but trades off against the "pay for what you got"
advertiser story in the nano band.

A hybrid is worth considering: **Model A with a Model-B-style
guaranteed floor on the 0–99 band only.** Mechanically, this is
"0–99 is billed at £25 regardless of exact interaction count".
Above 100 interactions, Model A tier-bump resumes. This preserves
Model A's performance story at higher tiers and Model B's floor
guarantee at the entry.

**None of §6 alters the sealed 65 / 30 / 5.**

## 7. Advertiser max-budget protection — verification

Checked explicitly.

| Model | Mechanism | Cap-exceed risk |
|---|---|---|
| Model A | Final charge = min(reached tier, cap) | Zero, by construction, if cap enforced at charge time |
| Model B | Total `G` = base + sum(credits); credits add discretely at thresholds | Zero, iff `base + max(credit_sum) ≤ cap` is enforced at booking |
| Hybrid Model A + 0–99 floor | Final charge = max(£25 floor, min(reached tier, cap)) | Zero, same guarantees as Model A if cap ≥ £25 |

Required enforcement points:

- **At booking** — the advertiser agrees a max cap. Pre-auth that
  cap via Stripe (Stripe-Indonesia blocker applies to activation
  but not to the design).
- **At any tier transition** — reject the transition if it would
  cross the cap. Display "cap reached" to both parties.
- **At settlement** — final capture ≤ pre-auth. Release
  remainder.
- **No silent cap raise.** Any cap-raise is an advertiser action
  requiring a second confirmation. Never auto-raised.

No scenario found in which the advertiser is billed above cap
under the models proposed.

## 8. Currency reconciliation — real issue the owner flagged

The study silently converted the owner's **$20** proposal to
**£20** and used £ throughout. That is an unauthorised
assumption.

### 8.1 Precedent in nexapp sealed catalogue

The nexapp Shop subscription is sealed in multiple regional
currencies simultaneously, **not via conversion**:

- £4.99 / €4.99 / $4.99 / Rp 89,000 per month

These are not 1:1 conversions of each other. £4.99 ≠ $4.99 ≠
€4.99 at any real-world exchange rate. They are regional price
anchors chosen for local purchasing-power alignment.

### 8.2 Options for regional sponsorship pricing

| Approach | Example of 0–99 band |
|---|---|
| **R-1** — regional anchors (follow nexapp precedent) | £20 / €20 / $20 / Rp 299,000 — not conversions, locally anchored |
| **R-2** — single global currency, FX conversion at advertiser's locale | $20 base, shown as ~£16 / €19 / Rp 310,000 at display |
| **R-3** — tie currency to the advertiser's Stripe account country | Each advertiser billed in their own currency at the nearest regional anchor |

Risk flags.

- **R-2 (FX conversion)** is operationally simplest but creates
  weekly price drift that is hard to explain.
- **R-1** is the cleanest match to the sealed nexapp Shop
  pattern. Creator earnings are cleaner to report.
- **R-3** is implementation-heavy.

### 8.3 Dependency on Q22 (entity jurisdiction)

The pricing-rate-card currency decision is downstream of Q22.
Entity jurisdiction determines Stripe presentation currency,
invoice currency, VAT rules, tax reporting obligations. It would
be an error to seal a rate card before Q22 is settled.

### 8.4 Correction

The study's £ figures should be read as GBP-equivalent
illustrations only. All numeric persona results carry across to
USD or EUR under R-1 provided regional anchors are chosen; they
do not automatically carry under R-2 FX conversion.

**New open decision P8 — regional pricing structure (R-1 / R-2 /
R-3), downstream of Q22.**

## 9. Complete list of decisions requiring a new owner seal

Compiled from this challenge and the prior study. Nothing is
sealed by this document.

| # | Decision | Status | Seal origin |
|---|---|---|---|
| P1 | Interaction definition — Option I / II′ / III / IV | OPEN | Study §2; this document §1 |
| P2 | Weight table for Option II′ (if chosen) — W-A / W-B / W-C / W-D or other | OPEN; evidence required per §3.2 | This document §3 |
| P3 | Model A / Model B / hybrid | OPEN | Study §4; this document §6 |
| P4 | Band curve shape — linear / front-loaded / other | OPEN | Study §7; this document §5.3 |
| P5 | Cap mandatory vs optional | OPEN | Study §6; verified §7 |
| P6 | Overperformance display wording | OPEN | Study §6 |
| P7 | Fraud ceiling parameters | OPEN | Study §5; expanded §2.1–§2.2 |
| P8 | Regional pricing structure R-1 / R-2 / R-3 | OPEN — downstream of Q22 | This document §8 |
| P9 | Dedup and anti-abuse rules per §2.1–§2.2 (one seal or per-signal?) | OPEN | This document §2 |
| P10 | Expected creator deliverables per campaign — for honest advertiser copy and for creator-economics math | OPEN | This document §5.1 |
| P11 | Launch with Option I flat vs hold open for weights evidence (§3.3 interim) | OPEN | This document §3 |
| Q22 | NEX entity jurisdiction | OPEN per r2 | Spec §F.2.B |
| Q25 | Rounding method M1 / M2 / M3 / M4 | OPEN per r2 | Spec §F.2.G |
| Q2 | Reserve custody structure | OPEN per r2 | Spec §F.2.E |
| Q11 | Tax posture | OPEN per r2 | Spec §E.6 |

## 10. Verdict on the pricing study

**Good direction, three real defects:**

1. **Option II mislabelled as seal-preserving.** Corrected in §1.
2. **Weights unevidenced and persona-sensitive.** §3 sensitivity
   test shows the chosen weight set determines the pricing model
   more than the band curve does. Needs evidence or should revert
   to Option I flat.
3. **Currency silently converted $ → £.** §8 flags regional
   pricing as its own open decision, downstream of Q22.

**Other findings worth carrying forward:**

- Persona modelling (§4) shows nano creators reach the 200–299
  band under Option I flat, not 0–99 — nano economics improve
  materially versus the study's conservative worst case.
- Pay-per-hour analysis (§5) confirms the 0–99 band under Model A
  £20 falls below UK Living Wage. Hybrid "Model A with 0–99
  guaranteed floor" fixes this cheaply.
- Advertiser cap protection (§7) verified across both models;
  requires pre-auth and reject-on-cap enforcement.

**Preserved blockers (unchanged):**

- All 15 Claude B blockers B1–B15.
- All spec OPEN items Q2, Q11, Q22, Q25 and the Q3 Path A
  sub-decisions §E.8.4.a–.h.
- No legal or accounting engagement authorised.

## 11. Recommended minimal path to a sealed sponsorship rate card

Only the owner can approve the following. This is a proposed
sequence, not a request for implementation authority.

1. **Seal P1 = Option I (five sealed signals, flat weight 1).** Simplest; truly preserves the 2026-12-22 seal; defensible to advertisers. Revisit weights after real-world data.
2. **Seal P9 = dedup rules at §2.1 and anti-abuse ceilings at §2.2.** Operational specificity needed before Option I flat can count anything.
3. **Seal Q22 (entity jurisdiction) and P8 (regional pricing) together.** The rate card cannot be set without them.
4. **Seal P3 as hybrid — Model A with guaranteed 0–99 floor.** Preserves the performance story, lifts the nano creator above Living Wage.
5. **Seal P4 band curve.** The owner's proposed linear +$5 / +£5 / +€5 per 100 is defensible under Option I flat per §4.2; front-loading at 0–99 to £25 is the hybrid in step 4.
6. **Seal P5 cap mandatory, P6 overperformance wording, P7 fraud ceilings.**
7. **Hold P2 and P11 open** — do not seal weights without evidence; do not seal Option II′ as the launch product.

Implementation authority remains withheld. Payment activation
remains blocked. The 65 / 30 / 5 allocation of `B = G − V − P`
remains the only sealed economic invariant. Everything in this
document that can be read as an argument changes nothing until
the owner says otherwise.

End of challenge.
