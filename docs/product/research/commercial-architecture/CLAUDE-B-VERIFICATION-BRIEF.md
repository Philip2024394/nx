# Claude B — Independent Verification Brief

**Subject under verification:** `docs/product/research/commercial-architecture/NEX-COMMERCIAL-ARCHITECTURE-v1.md` (the Specification) at revision 2026-12-25.
**Repository:** `D:\nx` (canonical NX, separate from nexapp per owner rule 2026-12-23 late).
**Authored by:** Claude 1, 2026-12-25.
**Purpose:** Independent, adversarial review of the Specification before any implementation authority is granted. Claude B must **challenge**, not merely confirm.

---

## 0. Governance for the verifier

- **Read-only.** No source edits. No migrations. No commits, pushes, deployments. No payment activation.
- **Independence is mandatory.** You must not defer to Claude 1's reasoning or framing. Where Claude 1 asserts a fact, verify it against the cited source. Where Claude 1 omits a consideration, name the omission.
- **Negative findings are kept.** Do not soften findings to improve presentation. Produce one output section for each of: VERIFIED, DISPUTED, UNVERIFIED, MISSING, BLOCKER.
- **Evidence standard.** Every implementation claim ("the code does X at file:line") must be checked by opening the file and matching the claim to the code at the cited line. If the line has moved or changed, mark the claim DISPUTED and record what was found.
- **Scope.** The whole Specification. Each of the following §1–§9 areas must be reviewed. Add further areas if material gaps are identified.

---

## 1. Sealed sponsorship allocation (Q1 — CLOSED 2026-12-25)

**Owner seal verbatim:** 65 % creator / 30 % NEX / 5 % reserve of the distributable base `B = G − V − P`. Invariant across subscription tier, creator status, promotional package and negotiated rate card. Three allocations separately recorded and auditable. Early-Bird 3-month rate-lock preserved.

**What Claude B must verify / challenge:**

1. **Mathematical consistency.** Walk through §F.2.A–§F.2.D. For each worked example, independently recompute `V`, `P`, `B`, `N`, `C_gross`, `R`. Flag any rounding, mis-labelled column, or line that silently shifts money between buckets.
2. **No tier-variance leakage.** Grep the Specification for any phrasing that could be read as "different split for a different subscription" (e.g. premium creator keeps more, promotional campaigns absorb into NEX share, Early Bird reduces reserve, etc.). The allocation must not vary. Flag any sentence that could later be used to justify a variance.
3. **Reserve-as-allocation vs reserve-as-authority.** The Specification claims the sealed 5 % is an allocation rule, not authority to spend. Verify §F.2.E and §F.2.F state this unambiguously; flag any wording that could be read as NEX revenue.
4. **Holdback independence.** The within-creator-share holdback `H` is a design *proposal* in §F.2.B. Verify that no worked example or downstream table treats `H` as part of the sealed 65 / 30 / 5.
5. **Pass-through purity.** `V` (VAT) and `P` (processing) must be true pass-throughs. Verify no silent allocation of `V` or `P` to NEX in §F.2.
6. **Early Bird compatibility.** The Specification claims the 3-month rate-lock is preserved. Verify that a locked campaign cannot be retroactively reallocated when a catalogue rate changes. If the current state-diagram (§F.4) or product-snapshot model (§F.3.C) silently rebases allocation on rate updates, flag it.
7. **Fairness interrogation.** Steelman a creator's objection to 30 % NEX share at low-value campaigns and a sustainability objection to 30 % at high-value campaigns. Record both arguments. Do not recommend changing the sealed allocation — the owner has sealed it — but surface the trade-off for the owner's awareness.

**Expected deliverable:** VERIFIED / DISPUTED / UNVERIFIED verdict per bullet, with per-bullet citations to the Specification.

---

## 2. Reserve legal and accounting treatment (Q2 — OPEN)

**Context.** Q1 sealed the allocation. Q2 is explicitly open. The owner's stated position: *"accepting the allocation does not authorise NEX to use or retain that money."*

**What Claude B must verify / challenge:**

1. **Custody models in §F.2.E.** Evaluate the three candidates (segregated client-money / trust; restricted-use accrual; third-party escrow). For each, name at least one jurisdiction-specific legal regime that governs it (e.g. FCA client-money rules in the UK; MiCA; state-level money-transmitter licensing in the US). Flag any claim in the Specification that conflates these.
2. **Commingling risk.** If `R` sits on NEX's balance sheet (restricted accrual), a NEX insolvency event could capture it. Document the creditor-waterfall implication in each custody model.
3. **Dispute-release waterfall.** Claude 1 proposes "refund → chargeback → dispute remedy → unused-portion disposition". Verify this ordering is coherent for each custody model. Flag ambiguity about who authorises each release.
4. **Advertiser's claim on `R`.** Under what circumstances does an advertiser have a legal claim on unused `R` (e.g. undelivered impressions, breach by NEX, bankruptcy)? Specification §F.2.E is thin here.
5. **Audit trail requirement.** The owner mandates "separately recorded and auditable" allocation. Verify the Specification names a specific accounting locus (table / ledger / report). If it only names them abstractly, record this as MISSING.
6. **Tax treatment of `R`.** Is `R` income to NEX at allocation, at disposition, or neither? Specification is silent; flag as MISSING pending tax advisor engagement (Q11).
7. **Creator holdback `H` custody.** If adopted (design proposal, not sealed), `H` is the creator's money held in trust. Verify §F.2.E recognises this is a liability, not revenue, and belongs in a segregated account.

**Expected deliverable:** gap analysis with a ranked list of items the owner's legal + accountancy counsel must sign off before any real sponsorship money is collected.

---

## 3. Shop subscription and storage economics (Q3 — OPEN)

**Context.** §E.8 presents a reconciliation of five audited nexapp memory seals against the current NX catalogue. Shop Plus / Shop Pro proposals withdrawn pending Q3.

**What Claude B must verify / challenge:**

1. **Memory audit integrity.** Independently open each cited memory file and verify the one-line summary in §E.8.1 is accurate. Memory files cited:
   - `design_nex_packages_indonesia_launch_2026_09_27.md`
   - `project_nex_launch_pricing_2026_10_20.md`
   - `project_nex_scope_reduction_sealed_2026_11_06.md`
   - `project_nex_trial_decision_2026_11_08.md`
   - `project_nex_themes_plus_sealed_2026_11_13.md`
2. **Nexapp-vs-NX binding question.** Claude 1 concludes nexapp seals are "strongest available prior art" but not automatically binding on NX. Is that the correct governance reading of the 2026-12-23-late separation memory (`feedback_nx_canonical_repo_nx_app_2026_12_23_late.md`)? Challenge if Claude 1 under- or over-states the binding force.
3. **NX catalogue drift ledger.** Verify §E.8.3's drift table by opening `src/lib/billing/catalog.ts` and checking each row. Flag any entry whose price, product cap, availability flag, or market has changed since the Specification was authored.
4. **"Creator = Shop" conclusion.** Claude 1 concludes the "€4.99 Creator subscription" the owner referenced is in fact the sealed Shop subscription (nexapp). Is this the strongest reading? Could it refer to a distinct sealed decision outside the audited corpus? If yes, name the memory file that disproves it.
5. **"€49 annually" status.** Claude 1 reports the €49 annual figure is **not located** in any sealed memory. Independently search for `€49`, `EUR 49`, `49 EUR`, `49/year`, `annual.*49` in the memory corpus. If you locate it, cite the file and correct §E.8.2.
6. **Themes+ retirement claim.** §E.8.1 asserts the one-time per-theme purchase is "RETIRED for new customers" per 2026-11-13. Verify from the source memory. Check whether any 2026-12 memory re-opens it.
7. **Storage economics sanity-check.** §E.5 claims 50 GB Pro storage ≈ £0.55 / mo cost of goods on Cloudflare R2. Independently verify current R2 pricing. If R2 pricing has changed, correct.
8. **Single-tier vs tier-split tension.** The 2026-11-06 seal fixed Shop as single-tier. The late-2026-12-22 seals (`project_nex_free_shop_discovery_2026_12_22.md`) and sponsorship work assume Shop exists. Do any 2026-12 memories re-authorise a tier split? If not, the Shop Plus / Shop Pro withdrawal is correct.
9. **Path A / B / C evaluation.** For each of §E.8.4's three paths, record the commercial trade-off, implementation cost, and compatibility with other sealed decisions (0 % commission, Vault bundling, Themes+). Do not recommend — present the trade-off.

**Expected deliverable:** path-comparison matrix suitable for owner decision, plus a flag list of any audit error in §E.8.

---

## 4. Shop → Live product ownership, eligibility, approval and snapshots (§F.3)

**What Claude B must verify / challenge:**

1. **Source-of-truth invariant.** §A.1 claims "every product that can be shown, promoted or sold originates in a creator's Shop" and "the sponsor composer cannot create a product". Verify this is *not* violated anywhere in the current code. Specifically check:
   - `src/lib/live/sponsorship/demo/catalog.ts` (`DemoAdvertiser`) — does it synthesise products?
   - `src/components/live/sponsorship/BookingFlow.tsx` — does it reference Shop products?
   - `src/lib/live/footer/eligible-products.ts` — the Specification cites lines 38-80 as the swap point.
   Where the invariant is currently violated (demo catalogue), flag it as REMAINING, not DISPUTED — the Specification acknowledges it.
2. **Opt-in eligibility field.** §F.3.A proposes `eligibleForSponsorship: boolean` on the Product interface. Verify no current field already provides this; verify the proposed default (`false`) is consistent with the owner's "creator consent precedes commitment" invariant.
3. **Snapshot immutability.** §F.3.C defines a `campaign_product_snapshot` table. Verify the snapshot captures every field that affects buyer trust (title, price, description, images, discount state, discount end). Any mutable field that can diverge post-booking and mislead a viewer is a MISSING.
4. **Snapshot vs live Product divergence.** §F.3.E addresses what the viewer sees when the live Product changes after booking. Is "snapshot wins for display, live wins for tap-through" coherent? Challenge if it creates a bait-and-switch.
5. **Permission matrix (§F.3.D).** Verify the matrix covers the full lifecycle (creator, advertiser, NEX moderator, viewer, dispute operator). Flag any missing actor.
6. **Creator-approval mandatory invariant.** The state diagram (§F.4) must have no path where a lock is placed on a creator's feed before explicit creator acceptance. Walk every state transition; flag any skippable step.
7. **Reservation hold model.** §F.4 proposes an expiring reservation (10-min soft hold during review; 48 h creator decision; 24 h advertiser payment). Challenge these windows against the business goal of "advertiser confidence" vs "creator time". Are any of them so short they induce accidental expiry?

---

## 5. Hire payment separation and Chat safety (§F.5)

**Context.** NEX does not touch Hire payments. Chat is the evidence layer. The three-tier safety model is proportionate; it must not accuse.

**What Claude B must verify / challenge:**

1. **No-NEX-money invariant.** Verify no flow in §F.5 or any §F.3–§F.6 reference silently routes a Hire payment through NEX.
2. **Three-tier detection (§F.5.B).** For each of the low / medium / high tiers, verify the pattern examples are **proportionate**. Owner direction (2026-12-25) was explicit: *"An external phone number or portfolio link alone should not trigger an accusation."* Flag any low-tier pattern that triggers a high-tier warning.
3. **False-positive floor.** For each tier, estimate false-positive rate. The medium tier must not read ordinary contact-sharing (portfolio link, phone number for off-platform delivery) as evasion.
4. **Copy integrity (§F.5.E).** Verify the honest-disclosure UI text does not accuse, does not use the word "fraud", and names only what NEX *cannot guarantee* (not what the user *is doing wrong*).
5. **Evidence preservation (§F.5.D).** Chat is the evidence layer. Verify messages, attachments, scopes and agreements are retained with timestamps + hashes sufficient for a later dispute. Flag any gap.
6. **Reporting pathway (§F.5.C).** Verify the escalation path leads to a human moderator for high-severity cases and does not auto-sanction.
7. **Dependency on Hire backend.** The Specification acknowledges the Hire backend is not built. Verify no §F.5 claim relies on a non-existent Hire backend as if it were present.

---

## 6. Tax, jurisdiction and payment-provider assumptions (§F.7)

**What Claude B must verify / challenge:**

1. **Stripe-Indonesia blocker.** Claude 1 references this as a standing constraint from memory. Verify from the primary memory source (`project_nex_future_creator_economy_research_2026_12_22.md` or similar) and from Stripe's public documentation (jurisdictional availability page).
2. **VAT MOSS.** The Specification references VAT MOSS. Note that for UK sellers post-Brexit, this is the **UK VAT One Stop Shop** or EU IOSS / OSS for EU VAT — verify the Specification uses the correct scheme name for the correct jurisdiction.
3. **Merchant-of-record claims.** Verify who is merchant of record for each engine (Shop: creator; Live: NEX; Hire: creator). Flag any accidental implication NEX is merchant of record for Shop sales.
4. **Reverse-charge for B2B advertiser.** §F.2.D assumes reverse-charge for UK B2B. Verify this is accurate for a UK NEX entity selling advertising to a UK VAT-registered advertiser. Check against HMRC VAT Notice 741A (place of supply of services).
5. **Payout provider per jurisdiction.** The Specification lists Payoneer / Wise / Xendit for Indonesian payouts. Verify each is operational in Indonesia for creator payouts in 2026-12 — provider availability shifts.
6. **KYC-lite threshold (Q21).** The Specification mentions "minimum campaign value threshold". Verify the regulatory floor (AML / KYC thresholds vary by jurisdiction; UK MLR 2017 and EU AMLD6 set different thresholds for different activities).
7. **Tax on creator holdback `H`.** Even as a design proposal, is `H` recognised as creator income at hold or at release? Flag the question; do not resolve.

---

## 7. Implementation matrix verification (§F.6)

**Context.** §F.6 lists ~32 rows of existing implementation vs required work, each with cited file paths and line numbers.

**What Claude B must verify / challenge:**

For **every row** in §F.6 with a cited `file:line` reference, open the file at the cited line and confirm the claim. Produce a per-row verdict:

- VERIFIED — claim matches code at cited line.
- DISPUTED — code at cited line does not match claim (record what was actually found).
- MOVED — the referenced symbol is present but at a different line (give the current line).
- MISSING — the referenced symbol is absent entirely.

Do not trust Claude 1's self-audit. Each `file:line` citation must be checked independently. This is the single most load-bearing audit — Claude 1 wrote the matrix from Claude 1's own reading.

**Secondary checks:**

- Are any REMAINING items actually BLOCKED (missing prerequisite)?
- Are any BUILT items actually partial (TODO / stub)?
- Are any WIRED items unused dead code (not actually referenced)?

---

## 8. All remaining OPEN / DEPENDENT decisions and their dependencies

For each OPEN or DEPENDENT item in the §F.8 decision register:

- Verify the "current position" accurately reflects the Specification's internal reasoning.
- Verify the DEPENDENT claims (Q14 → Q3, Q15 → Q2, Q18 → Q2). Are they really dependent, or could they be answered independently?
- Verify Q16 is correctly marked "ANSWERED by §E.8" — i.e. §E.8 fully addresses the historical Creator-subscription reconciliation. If any residual sub-decision remains outside §E.8, flag it as a new Q.
- Flag any decision missing from the register that the Specification's reasoning implicitly requires.

---

## 9. Doctrinal consistency (§H)

The Specification's doctrinal statement is:

> *"NEX earns from infrastructure, not from a creator's own customers."*

Walk the whole Specification and flag any provision that violates this doctrine — e.g. any NEX fee on a Shop product sale, any implicit commission on Hire payments, any "paid rank" that charges a creator's customer to be surfaced.

If the doctrine survives intact, verify §A.1's "zero NEX commission on creator Shop product sales" invariant is enforceable (not merely aspirational) given the Shop code at `src/app/api/products/route.ts` and surrounding transactional flows.

---

## 10. Output format for Claude B

Produce a single Markdown document at:

```
D:/nx/docs/product/research/commercial-architecture/CLAUDE-B-VERIFICATION-RESULT.md
```

Required structure:

```
# Claude B Verification Result — NEX Commercial Architecture v1

## Verdict summary
(one-line verdict per §1–§9)

## Per-section findings
### §1 Sealed sponsorship allocation
VERIFIED: (list)
DISPUTED: (list with evidence)
UNVERIFIED: (list with reason)
MISSING: (list)
BLOCKER: (list — items that must be resolved before implementation)

### §2 Reserve legal and accounting treatment
(same structure)

… etc through §9.

## Composite blocker list (ranked by severity)

## Items the author (Claude 1) over-claimed or soft-pedalled

## Items the author (Claude 1) missed entirely

## Recommendation
(bounded: "specification is adequate as-is", "adequate with the listed corrections", or "not adequate — rewrite required". Do not recommend implementation authority; that is an owner decision.)
```

**Facts vs opinions.** Clearly separate verified facts, unverified assumptions, recommendations, unresolved questions, and blockers. Preserve all negative findings — do not soften or omit to improve presentation.

---

## 11. Non-goals for Claude B

- Do not propose new features or architecture.
- Do not seal any decision — Claude B verifies; the owner seals.
- Do not re-open Q1 (sealed 2026-12-25) to re-argue the allocation percentage. Challenge the allocation's *presentation*, *accounting*, or *invariance* only.
- Do not suggest code changes — the governance envelope is specification-only.
- Do not mark an item VERIFIED unless the primary source was opened and matched against the claim.

---

## 12. Reference materials Claude B should read before starting

Required:

- `D:/nx/docs/product/research/commercial-architecture/NEX-COMMERCIAL-ARCHITECTURE-v1.md` (the Specification)
- `D:/nx/src/lib/billing/catalog.ts`
- `D:/nx/src/lib/billing/capabilities.ts`
- `D:/nx/src/app/api/products/route.ts`
- `D:/nx/src/lib/live/sponsorship/demo/catalog.ts`
- `D:/nx/src/components/live/sponsorship/BookingFlow.tsx`
- `D:/nx/src/lib/live/footer/eligible-products.ts`
- Each `file:line` citation in §F.6 of the Specification

Memory (nexapp historical seals — treat as prior art, not binding on NX):

- `C:/Users/Victus/.claude/projects/C--Users-Victus/memory/design_nex_packages_indonesia_launch_2026_09_27.md`
- `C:/Users/Victus/.claude/projects/C--Users-Victus/memory/project_nex_launch_pricing_2026_10_20.md`
- `C:/Users/Victus/.claude/projects/C--Users-Victus/memory/project_nex_scope_reduction_sealed_2026_11_06.md`
- `C:/Users/Victus/.claude/projects/C--Users-Victus/memory/project_nex_trial_decision_2026_11_08.md`
- `C:/Users/Victus/.claude/projects/C--Users-Victus/memory/project_nex_themes_plus_sealed_2026_11_13.md`
- `C:/Users/Victus/.claude/projects/C--Users-Victus/memory/feedback_nx_canonical_repo_nx_app_2026_12_23_late.md`

External authoritative sources (for Claude B to consult as needed):

- Stripe pricing documentation (processing fees by region)
- HMRC VAT Notice 741A (place of supply of services, reverse-charge B2B)
- FCA CASS 7 (UK client-money rules)
- Cloudflare R2 current pricing page (storage economics sanity check)

---

*End of verification brief. Awaiting Claude B engagement. Until Claude B has returned a result and the owner has reviewed it, the Specification is not promoted from specification to implementation authority.*
