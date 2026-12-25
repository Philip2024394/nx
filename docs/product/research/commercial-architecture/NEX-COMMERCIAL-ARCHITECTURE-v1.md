# NEX Commercial Architecture — v1 Specification

Status: SPECIFICATION — partially sealed, independently verified, not authorised for implementation.
Repo: `D:\nx` (canonical NX per owner rule 2026-12-23 late).
Authored: 2026-12-25 against owner direction *"NEX Commercial Architecture v1 — Owner Direction and Specification Gate"*.
Revision history:
- 2026-12-25 r1 — Q1 sealed by owner (65 / 30 / 5 sponsorship allocation). Reserve legal treatment (Q2) still open. Historical Creator-subscription reconciliation added (§E.8). Shop Plus / Shop Pro proposals WITHDRAWN pending explicit owner re-authorisation of a Shop tier split — see §E.8.
- 2026-12-25 r2 — Claude B independent verification completed (`CLAUDE-B-VERIFICATION-RESULT.md`, 42 VERIFIED / 9 DISPUTED / 5 UNVERIFIED / 17 MISSING / 15 BLOCKER). Audit **accepted by owner as verification record (D1); does not grant implementation authority.** Owner D1–D9 decisions applied: Q3 direction narrowed to **Path A** (D3); four new OPEN questions added to §F.8 (D4); presentation fixes to §F.2.C / §F.2.D / §F.2.E (D5); VAT terminology updated to UK VAT + EU OSS/IOSS (D6); draft §F.3.E snapshot-fallback copy added (D7); §F.5.B tier-2 phone-number-alone reclassified to tier 1 neutral reminder (D8); §A.1 invariant #6 and Q13 tightened for consistency (D9). **The sealed 65 / 30 / 5 allocation is unchanged.**
Supersedes: the earlier three-tier sponsorship rev-share proposal (`FREE 0/100 → Plus 50/50 → Pro 70/30`). That model is withdrawn.

**Sealed in this revision (owner, 2026-12-25):**
- **Q1 — sponsorship allocation.** 65 % creator / 30 % NEX / 5 % reserve of the distributable amount `B` (= gross − VAT − payment-processing). Allocation does not vary by subscription tier, creator status, promotional package or negotiated rate card. Three allocations must be separately recorded and auditable. Early-Bird 3-month rate lock preserved.

**Owner-stated directions in this revision (owner, 2026-12-25) — bind the solution space but still require legal / accounting / engineering completion before seal:**
- **Q2 direction.** NEX must not treat the 5 % reserve as operational revenue or freely available cash. Investigate independently safeguarded custody, including segregated client-money accounts and third-party escrow. Legal and accounting approval remains mandatory before any real sponsorship money is collected.
- **Q3 direction — Path A preferred (D3, 2026-12-25 r2).** Proceed on the basis of the **existing single-tier Shop subscription model** (§E.8.4 Path A). Do not introduce Shop Plus / Shop Pro. Before treating the model as final, document the exact NX implications for regional prices + currencies, product limits, Vault entitlement + capacity, Chat Themes entitlement, Themes+ treatment, and existing NX customer promises and catalogue entries. **nx.git and nexapp.git remain separate projects** — nexapp historical decisions are prior art, not automatic authority for NX. No billing, package or subscription activation.
- **Claude B independent verification (D1, 2026-12-25 r2).** Accepted as the verification record. Does **not** mean the specification is implementation-ready. The 15 catalogued blockers (notably reserve custody, entity jurisdiction, tax treatment and unresolved operational roles) remain real blockers.

**Still open (per §F.8):**
- Q2 final custody model (within the Q2 direction). Q3 NX-specific entitlement reconciliation output (within the Path A direction). Q4–Q21. **Q22–Q25** (new, D4): entity jurisdiction, insolvency / wind-down handling of `R` and `H`, creator-holdback tax timing, deterministic rounding policy.

Every other number, percentage, price and workflow in this document remains a **starting proposal for owner review**. Nothing here activates on merge. Nothing here authorises a payment.

---

## 0. Governance envelope

- Research and specification only.
- No source edits.
- No migrations, not even draft migrations.
- No commits, no pushes, no deployment.
- No payment activation. Stripe test-mode gate (`src/lib/server/stripe.ts:28`) and `available: false` on staged packages (`src/lib/billing/catalog.ts`) stay enforced.
- No change to existing owner-sealed decisions. Where this document overlaps an existing seal, it defers to that seal and flags the conflict in §9.

Claude B independent verification is REQUIRED before this document is promoted from specification to implementation authority.

---

## Section A. Three independent commercial engines (foundation)

Owner-accepted foundation. Not negotiable within this specification.

```
          NEX Creator Identity · one creator · one Chat
  ┌──────────────┬──────────────────┬────────────────────┐
  │              │                  │                    │
 SHOP          LIVE                HIRE               CHAT
 Creator       NEX-managed         Direct             Communication,
 product       advertising         creator ↔          agreements,
 catalogue     bookings,           customer           evidence.
 + direct      payments,           agreements.        Safety hub.
 sales.        creator             External pay
                compensation.      providers only.
                                   No NEX money.

 Revenue      Revenue              Revenue           Revenue
 model:       model:               model:            model:
 Subscription Advertiser pays →    Paid creator      none directly
 + storage.   NEX-managed split    tools /           (infra for
 0% on sales. (creator + NEX +     subscription      the three
              reserve).            (via Shop plan).  engines).
                                   0% commission.
```

Each engine has its own revenue model. No cross-engine revenue dependency.

### A.1 Load-bearing invariants

1. **Shop is authoritative.** Every product that can be shown, promoted or sold originates in a creator's Shop.
2. **No product invention outside Shop.** The sponsor composer cannot create a product; it must pick one from Shop.
3. **Creator consent precedes commitment.** No advertising lock is placed on a creator's feed before that creator has accepted the proposed campaign.
4. **NEX never holds Hire money.** Hire uses external providers.
5. **Chat is the evidence layer.** Agreements, scopes, attachments and dispute material remain in NEX Chat.
6. **Zero NEX commission on creator Shop product sales.** This is a competitive moat and not a lever to be adjusted later.
7. **Zero NEX commission on Hire engagements, permanently.** NEX does not collect, hold, route, custody or take a percentage of any Hire payment. Hire payment flows through external providers chosen by the parties; NEX's role is agreement + evidence (Chat) and safety (§F.5). This posture is permanent, parallel to invariant 6, and may not be adjusted by any future Hire feature work without a fresh owner seal of this invariant.

---

## Section B. Shop rules (owner-sealed foundation)

- Shop is the source of truth for all creator products.
- Free tier: **five published products** entry allowance (ALREADY enforced at `src/app/api/products/route.ts:164-194`).
- **0% NEX commission** on any product sold through a creator's Shop.
- Products must exist in Shop *before* they can be selected for a Live sponsorship campaign.
- Creators explicitly control sponsorship eligibility per product (new field; see §F.3).
- Shop subscription proposals in §F.2 do **not** overwrite existing Creator subscription decisions.
- Free-tier creators retain full Shop, full Chat, full discoverability. Subscription unlocks capacity + tools, never baseline access.

---

## Section C. Live sponsorship rules

- NEX manages advertiser payments and sponsorship bookings.
- Creators receive compensation on approved campaigns.
- NEX earns a platform-revenue share — **share percentage not yet sealed**.
- Creator approval is **mandatory** before a campaign confirms.
- Compensation and NEX revenue are stored as **separate line items** on the confirmed campaign record.
- Product + commercial-agreement details are frozen at `confirmedAt`. Later Shop edits cannot rewrite a confirmed agreement.
- The existing three-month Early Bird lock invariant is preserved. Day-based duration stepper (owner-sealed 2026-12-24) remains in place.
- Stripe-Indonesia blocker and all real-payment restrictions remain in force.
- **The 65 / 30 / 5 split is a starting proposal only.** §F.2 reworks the mathematics unambiguously and provides worked examples.

---

## Section D. Hire rules

- NEX does **not** collect or hold Hire payments.
- Creators and customers use suitable external payment providers (PayPal, Stripe direct between parties, or an appropriate escrow service).
- Agreements, scope, evidence and communication remain in NEX Chat.
- Off-platform contact attempts trigger **proportionate** safety warnings — never automatic fraud accusations.
- Legitimate contact sharing (portfolio link, scheduling call, voice conversation) MUST be distinguished from attempts to bypass the protected conversation.
- Reporting pathway is available for suspicious requests.
- **0% Hire commission** at this stage. No NEX payment handling.

---

## Section E. Subscription comparison (vs existing catalogue)

Full grounded comparison against `src/lib/billing/catalog.ts`. The important finding: there is **already a Shop subscription slot in the catalogue** that this specification must not silently overwrite.

### E.1 What already exists in `src/lib/billing/catalog.ts`

| Package code | Price | Currency | Grants | Products allowed | Market | `available` |
|---|---|---|---|---|---|---|
| `business_eur_monthly` | Stripe-authoritative (display 0) | EUR | BUSINESS + VAULT | — | Worldwide | **true** |
| `shop_uk_monthly` | £9.99 | GBP | SHOP | 500 | GB only | false |
| `shop_asia_monthly` | £4.99 | GBP | SHOP | 500 | ID/MY/SG/TH/VN/PH | false |
| `translator_monthly` | £2.99 | GBP | TRANSLATOR | — | Worldwide | **true** |
| `link_page_creator_monthly` | $2.99 | USD | LINK_PAGE_CREATOR | — | Worldwide | false |
| `link_page_business_monthly` | $5.99 | USD | LINK_PAGE_BUSINESS + CREATOR | — | Worldwide | false |
| `link_page_pro_monthly` | $9.99 | USD | LINK_PAGE_PRO + BUSINESS + CREATOR | — | Worldwide | false |
| `door_knocker_starter/professional/elite` | $55/$95/$125 one-time | USD | DOOR_KNOCKER_* | — | Worldwide | false |

Additionally, the Free tier enforces **5 published products** via `shopView.productAllowance` and the 5/500 split in `/api/products/route.ts:164-194`.

### E.2 Named "Creator" subscription in the catalogue

The only package in the NX catalogue whose name contains "Creator" is **`link_page_creator_monthly`** — a Link Page theming tier at $2.99/mo. It is unrelated to Shop capacity or sponsorship eligibility. **No general-purpose Creator subscription exists in the NX catalogue today.** The historical "Creator" terminology from nexapp memory is a different thing entirely — see §E.8.

Per owner direction: *"Shop Plus and Shop Pro must not silently replace the previously discussed Creator subscription."* The historical seals have now been surfaced (§E.8) and the Shop Plus / Shop Pro proposals are **withdrawn** pending explicit owner re-authorisation of a Shop tier split. They are not activations and should not be read as commitments.

### E.3 Reconciliation of Shop proposals with existing `shop_uk_monthly` and historical seals

Earlier revisions proposed Shop Plus at £9.99/mo with a 50-product cap. Three distinct facts now make this proposal **inconsistent with sealed history** and with the existing NX catalogue:

1. The NX catalogue already defines `shop_uk_monthly` at **£9.99 / mo for 500 products** (not 50). Available: false.
2. The nexapp seal **2026-11-06 Scope Reduction** fixed Shop at a **single tier model (no 3-tier Pro/Plus split)** with price **$9.99 / mo** ("Launch pricing memory 2026-10-20 anchor").
3. The nexapp seal **2026-11-08 Trial Decision** sharpened Shop price to **€4.99 / £4.99 / $4.99 / Rp 89,000 per month** with a **7-day free trial, card required, auto-charge day 8**; bundles Vault + Chat Themes; 0 % commission.

The Shop Plus / Shop Pro nomenclature therefore contradicts the single-tier seal. Section §E.8 presents the full reconciliation and the three candidate paths for owner decision (Q3).

**Until Q3 is sealed, Shop Plus and Shop Pro are WITHDRAWN as spec proposals. The spec assumes a single Shop tier for all downstream reasoning, and flags any dependency on a tier-split explicitly.**

### E.4 Overlap matrix — "Creator" vs Shop vs Business

| Capability concern | `business_eur_monthly` | `shop_uk_monthly` | `link_page_creator_monthly` | Proposed Shop Plus/Pro |
|---|---|---|---|---|
| Publish 500 products | — | **yes** | — | yes (Pro tier) |
| Publish 50 products | — | yes | — | yes (Plus tier) |
| Publish 5 products (free) | — | — | — | — (Free covers this) |
| Cover video on Shop | (unclear) | implicit via SHOP grant | — | yes |
| Variants, discount tools | (unclear) | implicit via SHOP grant | — | yes |
| NEX Vault | yes | — | — | not proposed |
| Link Page creator themes | — | — | yes | not proposed |
| Pageview + click analytics | — | — | yes | not proposed |
| Auto-translate on chat | — | — | — | not proposed (separate `translator_monthly`) |
| Sponsorship creator-side features | — | — | — | not resolved |
| Priority Creators-tab visibility | — | — | — | **MUST NOT be auto-granted** (see §F.2.H) |

**Conclusion:** Business + Shop + Link-Page-Creator + Translator are **four distinct entitlement families** today. Shop Plus/Pro would extend Shop. No tier should bundle Link-Page-Creator capabilities, Vault, or Translator unless a deliberate "premium" bundle is sealed — otherwise the catalogue grows incoherent.

### E.5 Storage economics (illustrative)

Free: 250 MB · Plus: 5 GB · Pro: 50 GB. Not sealed. Storage pack add-on: £2.99 / 5 GB / month.

Cloudflare R2 egress-free pricing: £0.011 / GB-month storage, free egress. 50 GB = £0.55/mo cost of goods for Pro's storage. Even accounting for backups, replication, and operational overhead, the storage cost at Pro tier is well below the proposed subscription price. Storage is a feature benefit, not a dominant cost driver.

### E.6 VAT handling (illustrative — terminology only; does not confirm NEX's tax obligations)

Terminology corrected 2026-12-25 r2 (D6). The pre-2021 **"VAT MOSS"** (Mini One Stop Shop) scheme has been replaced across the document with the current regimes:

- **UK VAT** — domestic UK VAT regime (20 % standard rate) administered by HMRC; applies to UK-resident NEX supplies to UK customers.
- **EU OSS** (One Stop Shop, Union / Non-Union schemes) — intra-EU B2C electronic / digital services; a UK-based platform supplying EU consumers typically uses the **Non-Union OSS** via a chosen EU member-state registration.
- **EU IOSS** (Import One Stop Shop) — low-value import goods; likely N/A to NEX subscriptions but included for completeness.

Illustrative treatment (will be confirmed by tax advisor against the sealed NEX entity jurisdiction — Q22):

- Subscriptions: NEX is merchant of record. UK VAT at 20 % on UK customer sales; EU consumer sales via Non-Union OSS (if NEX is UK-resident) or Union OSS (if NEX is EU-resident); Indonesia PPN 11 % only if NEX is registered in Indonesia (not currently); US sales tax varies by state and depends on economic-nexus thresholds.
- Shop product sales: creator is the merchant of record (consistent with 0 % NEX commission). Creator is responsible for their own VAT / GST / sales-tax thresholds.
- Sponsorship: NEX is merchant of record for the advertiser. UK VAT at 20 % on UK-resident-to-UK-resident B2C or B2B supplies; reverse-charge applies for cross-border B2B services under the general place-of-supply rule when the advertiser is VAT-registered outside NEX's country of residence. See §F.2.D for the worked example and the entity-jurisdiction assumption.
- Hire: NEX does not touch the transaction, so NEX does not collect VAT on Hire payments. Creator is responsible for own VAT on Hire income.

**This terminology correction does NOT settle NEX's actual tax registrations, obligations or jurisdictional treatment.** Those are owner / tax-advisor territory under Q11 (VAT jurisdiction strategy) and the new Q22 (entity jurisdiction). Full VAT registration strategy = §F.7 legal dependency.

### E.7 Annual pricing (optional, not sealed)

If annual plans are introduced: typical SaaS annual discount 15–20% off monthly × 12. Not required for v1. Flag only.

### E.8 Historical Creator-subscription seal reconciliation

Owner asked whether the "Creator: €4.99 monthly / €49 annually" and "Theme: separate €3.99 purchase" figures were approved, proposed or merely discussed, and how they relate to the current catalogue and the Shop Plus / Shop Pro proposal. This reconciliation is grounded against named memory files; every claim below is cited to its source memory.

**IMPORTANT governance context.** The memory files cited are **nexapp-context seals** (`Philip2024394/nexapp.git`). The late-2026-12-23 owner rule separated **`nx.git` and `nexapp.git` as two different projects**. So these seals are *not automatically binding* on the NX commercial architecture — they are the strongest available prior art, and the owner must decide whether to port, adapt, or supersede each for NX.

#### E.8.1 What the historical seals actually said

| Date | Source memory | Binding on | Seal in one line |
|---|---|---|---|
| 2026-09-27 | `design_nex_packages_indonesia_launch_2026_09_27.md` | nexapp | Two-tier Indonesia launch: NEX **GRATIS** (free) + **NEX BISNIS** at **IDR 99,000 / mo** (~USD 6) · annual **IDR 990,000** (12 for 10). Pro tier deferred. Never gate chat / identity / discovery. |
| 2026-10-20 | `project_nex_launch_pricing_2026_10_20.md` | nexapp | **Chat Themes** one-time per-theme purchase: **€3.99 / $3.99 / £3.49 / Rp 29,000**. **Business NEX Chat + Vault** subscription: **€9.99 / $9.99 mo · €99 / $99 yr (≈17 % annual save)**. **One Business package at launch**, not multiple tiers. Prices flagged as PROPOSAL (customer-validation required before hardcoding). |
| 2026-11-06 | `project_nex_scope_reduction_sealed_2026_11_06.md` | nexapp | Scope reduced to five surfaces: Chat (free) · Chat Themes ($3.99 one-time) · **Shop** (paid monthly, bundles Vault) · Vault · Community Notice. Shop = **USD 9.99 / mo or 99 / yr** (~17 % annual save). **Pay-only Shop (no free Shop tier).** 0 % commission copy STRUCTURAL. |
| 2026-11-08 | `project_nex_trial_decision_2026_11_08.md` | nexapp | Owner chose Option B: **7-day free trial, card required, auto-charge day 8**. Shop price sharpened to **€4.99 / £4.99 / $4.99 / Rp 89,000 per month**. **Single tier model (no 3-tier Pro / Plus split).** 10 products · 3 videos · 1 GB base · Vault bundled · Chat Themes included · 0 % commission. |
| 2026-11-13 | `project_nex_themes_plus_sealed_2026_11_13.md` | nexapp | **Themes+ monthly subscription** (one sub unlocks ALL paid themes) at **€2.49 / £1.99 / $2.49 / Rp 19,000 / A$3.99** (5 launch markets). **First paid theme free permanently** per account. **One-time per-theme purchase RETIRED for new customers** (existing ownership rows preserved). No free trial on Themes+. |

#### E.8.2 What "Creator: €4.99 monthly / €49 annually + Theme €3.99" actually corresponds to

There is **no sealed "Creator subscription" at €4.99 monthly** in the audited memory corpus. The closest matches are:

1. **"€4.99 monthly"** → is the sealed **Shop** price (2026-11-08), not a Creator subscription. The seal explicitly rejected a three-tier split.
2. **"€49 annually"** → closest sealed annual figure is **€99 / yr** for the earlier 2026-10-20 Business NEX Chat + Vault tier (since superseded by the 2026-11-08 single-tier Shop seal, which did not fix an annual price). The "€49" figure is not located in any sealed memory I can find.
3. **"€3.99 Theme separate purchase"** → is the **one-time Chat Theme** purchase sealed 2026-10-20, **RETIRED for new customers on 2026-11-13** in favour of **Themes+ at €2.49 / mo** (unlocks all paid themes; first premium theme free).

**Conclusion: the historical "Creator subscription" name most likely refers to the sealed Shop subscription (single tier, €4.99 / mo in nexapp context). The "€3.99 Theme" refers to a now-retired pricing model.**

#### E.8.3 Where the current NX catalogue has drifted

Comparing the audited nexapp seals against the live NX catalogue at `src/lib/billing/catalog.ts`:

| Sealed in nexapp | NX catalogue today | Drift |
|---|---|---|
| Shop = single tier **€ / £ / $ 4.99 / mo**, 10 products, Vault bundled, 7-day trial, card required | `shop_uk_monthly` = **£9.99 / mo, 500 products**, no trial; `shop_asia_monthly` = **£4.99 / mo, 500 products**, GBP-denominated for Asia | **Material drift.** Different price point, different product cap, no trial, GBP (not EUR / local currency) for Asia. |
| Themes+ monthly €2.49 / £1.99 / $2.49 / Rp 19,000 / A$3.99 | **No Themes+ entry** in NX catalogue | **Missing.** The retired one-time Chat Themes SKU also absent. |
| Business NEX Chat + Vault (2026-10-20, later folded into Shop) | `business_eur_monthly` (available: true, Stripe-authoritative price) | `business_eur_monthly` is live-available but bundle composition differs from any nexapp seal I can locate. |
| Chat free; identity / discovery never gated | NX has no `free_chat` package (expected — Chat is free, not a SKU) | No drift, structural. |

**None of the audited nexapp price seals are present as `available: true` in the NX catalogue today.** `business_eur_monthly` and `translator_monthly` are the only two packages flipped to `available: true`, and neither carries a nexapp-sealed Shop / Themes+ configuration.

#### E.8.4 Three candidate paths — Path A selected as preferred direction (Q3, owner, 2026-12-25 r2)

- **Path A — port and seal the nexapp model.** Remove `shop_uk_monthly` / `shop_asia_monthly` 500-product variants. Add a single **NX Shop** package at the nexapp-sealed price (**€4.99 / £4.99 / $4.99 / Rp 89,000** per month, 10 products, Vault bundled, 7-day trial, 0 % commission). Add a separate **NX Themes+** package (€2.49 / £1.99 / $2.49 / Rp 19,000 / A$3.99). No Shop Plus / Shop Pro. Retain `link_page_creator_monthly` as an independent entitlement.
- **Path B — reseal the catalogue as it stands.** Keep `shop_uk_monthly` at £9.99 / 500 and `shop_asia_monthly` at £4.99 / 500 as-is. Formally retire the nexapp seals as non-binding on NX (since nx and nexapp are separate projects). Choose whether Themes+ is needed for NX at all.
- **Path C — hybrid.** Adopt nexapp pricing (Path A) **but** allow an upgrade shelf (Shop Plus / Pro) later as separate sealed tiers if proven necessary, explicitly out-of-scope for v1. First release is single-tier.

**Owner direction (D3, 2026-12-25 r2): Path A is the preferred design direction.** Path B and Path C remain on record for history but are not the active direction. Path C is explicitly excluded by the "no Shop Plus / Shop Pro at this stage" clause of the Q3 direction.

**Path A is a direction, not permission to copy nexapp blindly.** `nx.git` and `nexapp.git` remain separate projects (owner rule 2026-12-23 late). Before Path A can be treated as final, this specification must document, in named sub-sections and with explicit NX citations (not nexapp citations), exactly what NX is adopting from each dimension:

- **E.8.4.a — Regional subscription prices and currencies for NX Shop.** For each market (UK / EEA / US / Indonesia / Malaysia / Singapore / Thailand / Vietnam / Philippines / Australia), the proposed NX price point, display currency and Stripe-charge currency. Compare with the existing `shop_uk_monthly` (£9.99 GBP) and `shop_asia_monthly` (£4.99 GBP) entries — both staged `available: false` — and flag the GBP-for-Asia drift from the nexapp seal's local-currency intent.
- **E.8.4.b — Product limit.** Proposed NX Shop published-product cap and its relationship to the Free-tier 5-product cap (already live at `src/app/api/products/route.ts:164-194`). Nexapp sealed 10 products per paid Shop; existing NX catalogue entries say 500. Material contradiction requiring explicit resolution.
- **E.8.4.c — Vault entitlement and capacity for NX.** Nexapp sealed Vault bundled with paid Shop. On NX, `business_eur_monthly` currently bundles BUSINESS + VAULT. Document whether the NX Shop (Path A) also bundles Vault, and whether `business_eur_monthly` therefore overlaps or is retained as a distinct SKU, plus the proposed Vault storage capacity on each.
- **E.8.4.d — Chat Themes entitlement for NX.** Nexapp 2026-11-08 Shop included Chat Themes; nexapp 2026-11-13 later retired one-time per-theme purchases for new customers and introduced Themes+ as a separate subscription. Document whether NX Shop bundles access to all paid Chat Themes (equivalent to Themes+), or ships without theme access and sells Themes+ separately.
- **E.8.4.e — Themes+ treatment on NX.** Add NX Themes+ as a separate SKU (per Path A) — document price per market, storage / feature scope, and whether a "first paid theme free permanently" rule is ported. NX catalogue currently has no Themes+ entry.
- **E.8.4.f — Existing NX customer promises and catalogue entries.** NX catalogue entries are staged `available: false` (see §E.1), so there are no live NX Shop customers today. Document that fact as the reason customer-promise preservation on NX reduces to *catalogue* preservation, not *customer* preservation, and that this is the material divergence from the nexapp context (which had live subscribers). Any earlier NX marketing referencing `shop_uk_monthly` £9.99/500 or `shop_asia_monthly` £4.99/500 must be surfaced and reconciled.
- **E.8.4.g — Stripe-Indonesia blocker for IDR activation.** Path A requires IDR pricing for the Indonesia market; Indonesian activation remains blocked by Stripe-Indonesia until NEX entity jurisdiction (Q22) and payment provider (Q10) are sealed.
- **E.8.4.h — Material contradictions carried over.** The 500-product vs 10-product discrepancy, the GBP-for-Asia vs local-currency discrepancy, and the absent Themes+ entry are all catalogue-level contradictions that Path A resolves by changing the catalogue; the spec must NOT silently assume the resolution is harmless. Each resolution is a staged (not activated) catalogue edit that requires a separate sealed decision before `available: true` is flipped on any package.

**Nexapp historical decisions are prior art, not automatic NX authority.** Claude may cite nexapp seals in this reconciliation but must mark every port as a *proposed NX adoption* requiring explicit owner seal, not as an inherited rule. This is a specification direction only: **no billing, package or subscription activation.**

#### E.8.5 Material contradictions to resolve

- **Shop Plus / Shop Pro proposals** (earlier revisions of §E.3; see also §F.2.H paid-visibility policy which explicitly does NOT bundle visibility into Plus/Pro) **contradict** the 2026-11-06 single-tier seal. WITHDRAWN per Q3 Path A direction (r2).
- **`shop_uk_monthly` at £9.99 for 500 products** contradicts the 2026-11-08 single-tier Shop seal at £4.99 for 10 products. One is wrong for NX; owner must choose in Q3.
- **Absent Themes+ entry in NX catalogue** contradicts the 2026-11-13 Themes+ seal (if that seal is meant to bind NX). Owner must decide whether Themes+ is a v1 NX SKU.
- **Payment-provider decision for Indonesia (Q10)** must settle before any of the IDR-denominated nexapp seals can be ported to NX — Stripe-Indonesia blocker still binds.

---

## Section F. Required deliverables

### F.1 Authoritative commercial architecture

```
        ┌──────────────── NEX Platform ────────────────┐
        │                                              │
        │   SHOP           LIVE           HIRE         │
        │   subscription + sponsor booking + external  │
        │   storage        payment          payment    │
        │                  + split          providers  │
        │       │             │                │       │
        │       └──────── CHAT (evidence) ─────┘       │
        │                                              │
        └──────────────────────┬───────────────────────┘
                               │
                 ┌─────────────┴──────────────┐
                 │                            │
             Creators                     Advertisers
             (shop owners,                 (businesses
              service providers)            booking sponsorship)
                 │                            │
             Customers                    end viewers
             (shop buyers,                of Live content
              Hire clients)
```

**Flow of value:**
- Advertiser → NEX (sponsorship payment) → split into Creator compensation + NEX revenue + reserve.
- Customer → Creator (Shop product payment, direct, no NEX cut).
- Customer → Creator (Hire payment, external provider, no NEX cut).
- Creator → NEX (subscription payment for Shop tier, Vault, Translator, Link Page tiers).
- All parties → Chat (communication, agreements, evidence).

**Nothing in this architecture requires NEX to take a percentage of any creator's own customer.**

### F.2 Complete revenue and cost model — corrected mathematics + worked examples

The 65 / 30 / 5 presentation in my previous report was ambiguous. This specification resolves it. **The allocation itself is OWNER-SEALED (2026-12-25); the legal and accounting treatment of the 5 % reserve remains open (Q2).**

#### F.2.A Definitions

- `G` = advertiser's gross payment (what the advertiser's card is charged).
- `V` = VAT or equivalent transaction tax, if applicable, remitted to the tax authority. Pass-through. NEX never keeps `V`.
- `P` = payment-processing fee (Stripe or equivalent). Pass-through. NEX never keeps `P`.
- `B` = net allocation base = `G − V − P`.
- `N` = NEX platform revenue.
- `C_gross` = creator compensation at headline.
- `H` = creator holdback (reserve withheld from creator's own share, released at term completion absent dispute).
- `C_cash` = creator cash paid on confirm = `C_gross − H`.
- `R` = sponsorship reserve (allocation = 5 % × B, SEALED; custody OPEN per Q2; chargeback / refund / dispute buffer carved from base, not from creator share). Previously labelled `R_ops` in earlier revisions; renamed r1 2026-12-25 to avoid implying NEX ownership while Q2 is open.

#### F.2.B Sponsorship allocation rule — OWNER-SEALED 2026-12-25

**OWNER-SEALED, mandatory commercial rule:**

```
C_gross = 0.65 × B    (creator compensation, 65 % of distributable base)
N       = 0.30 × B    (NEX platform revenue, 30 % of distributable base)
R       = 0.05 × B    (sponsorship reserve, 5 % of distributable base)
──────────────────────
          1.00 × B    ← total
```

- `B` is the distributable sponsorship amount after separately accounting for VAT / equivalent tax `V` and payment-processing cost `P` (i.e. `B = G − V − P`). `V` and `P` are pass-throughs; NEX never retains them.
- The allocation does **not** vary by subscription tier, creator status, promotional package or negotiated rate card.
- All three allocations must be **separately recorded and auditable**. The reserve is not a hidden NEX revenue line — it is its own ledger entry.
- The **Early Bird** 3-month rate-lock principle is preserved (locked price + locked allocation for a given booking). A locked campaign is not retroactively adjusted when the catalogue rate changes.

**Important distinction — reserve ownership is not sealed.** The 5 % reserve `R` is allocated, not owned. Its legal custody, segregation, release conditions, accounting treatment and dispute handling remain **Q2 (open)**. Until Q2 is sealed, the system must not treat `R` as NEX operational revenue, must not spend it, and must not advertise its treatment.

**NEX entity jurisdiction — an assumption, not a seal (Q22 OPEN, D5 2026-12-25 r2).** The worked examples below present VAT and reverse-charge outcomes that depend on where the NEX entity is incorporated and tax-resident. The examples assume **NEX is UK-resident for VAT** for §F.2.C (UK consumer, VAT-inclusive), and present §F.2.D (UK B2B reverse-charge) under the alternative assumption that NEX is **non-UK-resident** so the UK VAT-registered advertiser self-accounts via reverse-charge. These are *presentation* assumptions used to demonstrate the sealed 65 / 30 / 5 mathematics under two tax scenarios — they are not statements of NEX's actual entity residency. The actual residency decision is Q22 and is upstream of §F.2.D, §E.6, §F.7, Q10 and Q11.

**Deterministic ledger rounding — not sealed (Q25 OPEN, D5 2026-12-25 r2).** The 65 / 30 / 5 percentages applied to a minor-unit base `B` will not in general divide cleanly into cents. Independently rounding each allocation can over- or under-shoot `B` by one minor unit (see §F.2.G). The sealed allocation does **not** mandate a specific rounding method; a deterministic method must be selected before any ledger write so that the three recorded allocations always reconcile to the exact `B` received. Candidates are documented at §F.2.G for owner review.

**Creator holdback — proposed, not sealed.** Independently from the sealed 65/30/5 allocation, a timing split *inside* the creator's own 65 % share remains a design proposal:

```
H       = 0.05 × C_gross = 0.0325 × B    (creator holdback, 5 % of creator share)
C_cash  = 0.95 × C_gross = 0.6175 × B    (creator cash paid on confirm)
```

At term completion absent dispute, the creator receives the additional `H`. Total creator earnings if no dispute = `C_gross = 0.65 × B` — the sealed 65 % is unchanged; the holdback is only a within-creator-share timing split. **Whether to adopt this holdback at all, and whether its structure is distinct from the sealed 5 % reserve `R`, are open design questions and must not be confused with the sealed allocation.**

Worked examples (§F.2.C, §F.2.D) illustrate the sealed allocation with the proposed holdback included for completeness — the headline 65 / 30 / 5 is fixed; the holdback split is illustrative only.

#### F.2.C Worked example — small 30-day campaign, VAT-inclusive consumer advertiser (UK)

Allocation is sealed; holdback is illustrative (see §F.2.B). Assumes **NEX UK-resident for VAT** (presentation assumption, not sealed — see Q22). Three Stripe-fee scenarios shown to replace the earlier single best-case figure; NEX revenue `N` is unaffected by the fee rate (only `B` shrinks).

Stripe fee rate scenarios (published Stripe rates, 2024-2026):
- **S1 UK standard card:** 1.5 % + £0.20
- **S2 EEA card:** 2.5 % + £0.20
- **S3 International card:** 3.25 % + £0.20
Currency conversion for presentation: £1 ≈ $1.25. All minor-unit columns show **US$**.

| Line | S1 (UK) US$ | S2 (EEA) US$ | S3 (Intl) US$ |
|---|---|---|---|
| Advertiser gross `G` (card charge, inc. 20 % UK VAT) | 120.00 | 120.00 | 120.00 |
| VAT `V` remitted to HMRC (−) | 20.00 | 20.00 | 20.00 |
| Stripe processing `P` on gross (−) | 2.05 | 3.25 | 4.15 |
| **Distributable base `B`** | **97.95** | **96.75** | **95.85** |
| NEX platform revenue `N` (30 % × B, **SEALED**, natural rounding) | 29.39 | 29.03 | 28.76 |
| Creator compensation `C_gross` (65 % × B, **SEALED**, natural rounding) | 63.67 | 62.89 | 62.30 |
| Sponsorship reserve `R` (5 % × B, **SEALED**, natural rounding; legal treatment OPEN) | 4.90 | 4.84 | 4.79 |
| Sum of allocations under natural rounding | **97.96** | **96.76** | **95.85** |
| Reconciliation residual (sum − `B`) under natural rounding | **+$0.01** | **+$0.01** | **$0.00** |
| Creator holdback `H` (5 % × C_gross = 3.25 % × B, **illustrative only**) | 3.18 | 3.14 | 3.12 |
| **Creator cash on confirm `C_cash`** (illustrative) | **60.49** | **59.75** | **59.18** |
| Creator cash at term end (if no dispute, illustrative) | 3.18 | 3.14 | 3.12 |
| Creator total if no dispute | 63.67 | 62.89 | 62.30 |

**Reconciliation residual explained.** In S1, natural half-up rounding of 0.65 × 97.95 = 63.6675 → 63.67, 0.30 × 97.95 = 29.385 → 29.39, 0.05 × 97.95 = 4.8975 → 4.90. The three cents sum to 97.96 — one cent above `B`. S2 produces the same artefact; S3 rounds cleanly. The ledger must choose a deterministic rounding method (§F.2.G) so this residual never leaks. Under the "residual-to-reserve, banker's rounding" candidate (method M2 in §F.2.G), S1 becomes `N = 29.38, C_gross = 63.67, R = B − N − C_gross = 4.90`, summing to exactly 97.95.

**Stripe fee note.** The three scenarios demonstrate that the earlier single-rate presentation was not representative. Actual campaign economics will vary by the advertiser's card origin. This range should be used in advertiser-facing economics materials unless NEX enforces a card-origin restriction (not proposed). **Published Stripe rates subject to change — the figures above are illustrative 2024-2026 rates and must be re-checked by advisor before any pricing material ships.**

#### F.2.D Worked example — mid-sized 90-day campaign, VAT-registered B2B advertiser (UK, reverse-charge)

**Entity-jurisdiction assumption (D5 2026-12-25 r2):** reverse-charge works for this UK VAT-registered advertiser only if **NEX is NOT UK-resident for VAT** (e.g. an EEA-resident NEX entity supplying advertising services to a UK VAT-registered business). If NEX is UK-resident, the supply is UK-to-UK and normal 20 % UK VAT applies with input-recovery by the advertiser — see the alternative "S2 in-UK B2B" column below. The actual assumption depends on Q22. Three Stripe-fee scenarios shown as in §F.2.C.

| Line | S1 (non-UK NEX, UK B2B reverse-charge, UK card) US$ | S2 (UK-resident NEX, UK-to-UK B2B, UK VAT applies, UK card) US$ | S3 (non-UK NEX, UK B2B reverse-charge, Intl card) US$ |
|---|---|---|---|
| Advertiser gross `G` (card charge) | 1,000.00 | 1,200.00 (inc. 20 % UK VAT) | 1,000.00 |
| VAT `V` treatment | $0.00 (advertiser self-accounts) | $200.00 (NEX collects, remits HMRC; advertiser recovers as input VAT) | $0.00 (advertiser self-accounts) |
| Stripe processing `P` on gross (−) | 15.20 (1.5 % + £0.25) | 18.25 (1.5 % + £0.25 on £1,200 ≈ $23.25 → on $1,200 gross use rate directly: 1.5% × 1200 + $0.25 = 18.25) | 32.75 (3.25 % + £0.25 on $1,000) |
| **Distributable base `B`** | **984.80** | **981.75** | **967.25** |
| NEX platform revenue `N` (30 % × B, **SEALED**, natural rounding) | 295.44 | 294.53 | 290.18 |
| Creator compensation `C_gross` (65 % × B, **SEALED**, natural rounding) | 640.12 | 638.14 | 628.71 |
| Sponsorship reserve `R` (5 % × B, **SEALED**, natural rounding; legal treatment OPEN) | 49.24 | 49.09 | 48.36 |
| Sum of allocations under natural rounding | 984.80 | 981.76 | 967.25 |
| Reconciliation residual (sum − `B`) under natural rounding | $0.00 | **+$0.01** | $0.00 |
| Creator holdback `H` (5 % × C_gross = 3.25 % × B, **illustrative only**) | 32.01 | 31.91 | 31.44 |
| **Creator cash on confirm `C_cash`** (illustrative) | **608.11** | **606.23** | **597.27** |
| Creator cash at term end (if no dispute, illustrative) | 32.01 | 31.91 | 31.44 |
| Creator total if no dispute | 640.12 | 638.14 | 628.71 |

**Reconciliation note.** S2 produces a +$0.01 natural-rounding residual from `B = 981.75`. Under method M2 ("residual-to-reserve, banker's rounding", §F.2.G) the residual is absorbed by `R`.

**Entity-jurisdiction impact.** S1 and S3 give NEX a larger `B` (and therefore a larger absolute NEX revenue `N`) than S2 for the same advertiser card charge, because S2 has UK VAT taken off the top. A UK-resident NEX supplying UK VAT-registered advertisers would collect VAT on the headline charge and owe it to HMRC — the advertiser is unharmed via input-recovery, but NEX's reported top-line is larger while `B` is smaller. This is a reporting + cashflow consequence of Q22, not a change to the sealed 65 / 30 / 5 ratios.

Note: the original table rows (prior revision) have been consolidated above; the symbol `R_ops` is renamed `R` (sponsorship reserve) to avoid implying NEX ownership while Q2 is open. **The sealed 65 % / 30 % / 5 % allocation of `B` is unchanged across all scenarios.**

#### F.2.E Reserve legal / accounting structure — OPEN (Q2)

The sealed 5 % reserve `R` and the proposed creator holdback `H` cannot sit in NEX's general treasury without an explicit legal and accounting structure. The owner has explicitly withheld approval to treat the reserve as NEX operational revenue:

> *"The 5 % reserve's legal and accounting treatment remains a separate question; accepting the allocation does not authorise NEX to use or retain that money."* — owner, 2026-12-25

**Jurisdictional regimes named (D2 docs, 2026-12-25 r2).** Each custody model maps to specific regulatory regimes depending on where NEX is incorporated (Q22). The named regimes below are *illustrative references for legal-advisor engagement*, not confirmations that NEX is subject to any of them:

| Custody model | Likely regulatory regime by NEX residency | Notes |
|---|---|---|
| Segregated client-money (bank) — UK-resident NEX | **FCA CASS 7** client-money rules | Requires permission to hold client money; segregated bank account; daily reconciliation; CASS audit |
| Segregated client-money (bank) — US-resident NEX | **State-level money-transmitter licensing** (e.g. NY DFS, CA DFPI) or **federal agent-of-payee** structure | Highly state-dependent; MSB registration with FinCEN |
| Segregated client-money (bank) — EEA-resident NEX | **PSD2 safeguarding** (payment-institution licence) or e-money institution (**EMD2**) safeguarded account | Requires authorisation from an EEA competent authority |
| Restricted-use accrual on NEX balance sheet | No specific regulatory regime — but **UK accounting standards** (FRS 102 / IFRS) govern provision classification; **not** a client-money protection | Owner direction explicitly *disfavours* this model; left on record for history only |
| Third-party escrow | Escrow provider's own regulatory status (e.g. **SRA client-account** rules for a solicitor; US escrow agent licensing; EEA PSD2) | NEX inherits counter-party risk; escrow agreement defines release waterfall |

The actual regime selected depends on Q22 (entity jurisdiction) and advisor engagement. No legal / accounting engagement is authorised by this specification.

Options to be evaluated by legal + accountancy before any real sponsorship money is collected:

- **Reserve `R` (5 % of B, SEALED allocation).** Candidate custody models:
  - **Segregated client-money / trust account.** Reserve is not NEX's money; sits in a separate account with a release waterfall (refund → chargeback → dispute remedy → unused-portion disposition per Q15). Highest trust strength; highest operational cost.
  - **Restricted-use accrual on NEX balance sheet.** *Owner direction disfavours this model.* Reserve would be NEX's money ring-fenced only by policy; creditor-waterfall capture in an insolvency scenario would include `R`. Retained on record only to show the alternative that was rejected.
  - **Third-party escrow.** External provider holds the reserve. Removes NEX custody risk; adds counter-party risk and fees.
- **Creator holdback `H` (proposed timing split inside the sealed 65 %).** Regardless of whether holdback is adopted, it would be the creator's own money held by NEX in trust — a liability, not revenue — so it belongs in a segregated client-money or equivalent escrow structure. Automatic release at `term_complete + N days` absent an open dispute. Holdback must not be adopted until creator-income tax recognition timing is resolved (Q24).
- **Unused `R` at term close.** Explicit disposition policy required (roll into reserve pool, creator-benefit fund, refund to advertiser, etc.). See Q15.

**Insolvency / wind-down scenarios — differ by custody model (Q23 OPEN, D2 docs).** Advertiser and creator disclosure must reflect the chosen model:

| Scenario | Segregated client-money | Restricted-use accrual | Third-party escrow |
|---|---|---|---|
| NEX enters administration / wind-up with `R` held and campaign running | `R` is not NEX property — protected from NEX creditors; administrator must distribute per custody rules (release waterfall) | `R` is NEX property on balance sheet — **captured by creditor waterfall**; advertiser / creator are unsecured claimants | `R` sits with escrow provider; release governed by escrow agreement; NEX insolvency does not impair `R` directly |
| Pending dispute at NEX insolvency | Dispute moderation continues under administrator or appointed trustee; `R` disposition per waterfall | Dispute remedy becomes an unsecured claim | Escrow agreement defines dispute pathway |
| Creator holdback `H` at NEX insolvency | Protected as client money | **Captured by creditors** — fails the "holding in trust" characterisation | Protected if held at escrow |
| Advertiser refund owed from `R` at NEX insolvency | Refundable from segregated account | Unsecured claim | Refundable from escrow |

**Disclosure consequence.** Under restricted-use accrual, any advertiser- or creator-facing "your reserve is protected" copy would be inaccurate. Under segregated client-money or third-party escrow, honest copy must still disclose that protection applies to funds held in the account, not to campaign outcomes. **No advertiser- or creator-facing disclosure of reserve safety may be published until Q2 is sealed and the corresponding custody regime is in place.**

A legal / accountancy sign-off MUST land before any real sponsorship money is collected. Until then, the sealed allocation is a **ledger rule**, not an authorisation to spend `R`. This is a §F.7 blocker. **No legal or accounting engagement is authorised by this specification revision.**

#### F.2.F Presentation rules — how the sealed allocation is described

Per owner direction (*"The three allocations must be separately recorded and auditable"*):

- Every public-facing presentation must state unambiguously that:
  - **30 % is NEX platform revenue.**
  - **65 % is creator compensation.**
  - **5 % is the sponsorship reserve, whose legal treatment is pending (Q2); NEX does not currently have authority to use or retain it.**
- "5 % of creator share" and "5 % of base" must never be used interchangeably again in any NEX document; if a within-creator-share holdback is ever introduced (Q2 subdecision), it must be labelled distinctly.
- Cost-to-serve estimate: ~0.5–1.5 % of `B` in infrastructure + moderation + support. 30 % NEX share is sustainable at reasonable scale.
- Chargeback rate (historical e-commerce) ~0.5–1.0 % of transactions. A 5 % reserve is well-sized against that — but adequacy depends on Q2's final custody structure.

#### F.2.G Deterministic ledger-rounding methods — proposed for owner review (Q25 OPEN, D5 2026-12-25 r2)

Applied to a minor-unit base `B`, the sealed ratios 0.65 / 0.30 / 0.05 do not in general divide into whole minor units. Independent natural-rounding of each allocation can produce a reconciliation residual of ±1 minor unit (see §F.2.C S1/S2 and §F.2.D S2). A deterministic method must be selected so the three recorded allocations always reconcile to the exact `B` received. **Four candidate methods proposed; none sealed. Sealed 65 / 30 / 5 is unchanged — these methods only decide which allocation absorbs the sub-minor-unit remainder.**

Notation: all computations are in minor units (pence / cents / rupiah / ...). `round()` means round-half-up to the nearest minor unit. `bround()` means banker's rounding (round-half-to-even). All methods compute two of the three allocations by rule and derive the third as the residual, so the sum **always equals** `B` exactly.

| # | Method | Definition | S1 §F.2.C result (B = 97.95) | Trade-off |
|---|---|---|---|---|
| M1 | Residual-to-reserve (half-up) | `N = round(0.30 × B)`, `C_gross = round(0.65 × B)`, `R = B − N − C_gross` | N = 29.39, C_gross = 63.67, R = 4.89 (vs natural 4.90) | Reserve absorbs the drift; creator and NEX figures are predictable from the gross rate card. Conservative to NEX and creator. |
| M2 | Residual-to-reserve (banker's) | `N = bround(0.30 × B)`, `C_gross = bround(0.65 × B)`, `R = B − N − C_gross` | N = 29.38, C_gross = 63.67, R = 4.90 | Same shape as M1 but with half-to-even; eliminates systematic drift over large volumes. |
| M3 | Residual-to-NEX (half-up) | `C_gross = round(0.65 × B)`, `R = round(0.05 × B)`, `N = B − C_gross − R` | C_gross = 63.67, R = 4.90, N = 29.38 (vs natural 29.39) | NEX absorbs the drift; creator and reserve figures are predictable. Best for creator-communication consistency. |
| M4 | Largest-remainder (Hamilton) | Compute floor-of-percentage for each; distribute leftover minor units to allocations with largest fractional parts | N = 29.38, C_gross = 63.68, R = 4.89 (S1 example) | Fairest in expectation; matches electoral quota-residual logic; most complex to implement and audit. |

**Method trade-offs summarised:**

- **M1 / M2** keep the creator's gross headline exact at the sealed ratio (0.65 × B rounded) and NEX's headline exact at the sealed ratio (0.30 × B rounded); the reserve absorbs ±1 minor unit. Attractive if creator-facing earnings statements must reconcile cleanly back to the rate card.
- **M3** keeps the creator's gross and the reserve exact at the sealed ratio; NEX absorbs ±1 minor unit. Attractive if reserve-ledger audits must reconcile cleanly against sealed 5 %.
- **M4** optimises for long-run fairness (no systematic bias toward any allocation) but complicates per-row explainability.

**Reconciliation guarantee for all four methods:** `N + C_gross + R = B` exactly, by construction. The sealed 65 / 30 / 5 ratios are preserved in the rounding, not altered.

**Not sealed.** Each method has downstream consequences for creator-facing invoicing, reserve-ledger audit tie-out, and advertiser-facing economics displays. Owner decision required (Q25) before any ledger write.

#### F.2.H Paid Creators-tab ranking — SEPARATE policy, NOT a subscription benefit

Owner direction: *"avoid automatically granting paid Creators-tab ranking as a Shop Plus benefit. Better shop tools and additional capacity are legitimate subscription benefits; paid visibility needs a separate, transparent policy."*

This specification confirms: paid Creators-tab visibility is **not** bundled into Shop Plus / Shop Pro. If paid-visibility surfaces exist in future, they must:
- Be clearly labeled as paid placement.
- Be bought as a separate, transparently-priced surface.
- Never silently reorder organic rankings.
- Never apply to the Deals surface (sealed 2026-12-23).

### F.3 Shop → Live data and permission model

#### F.3.A Product eligibility field (new)

Add a field to `src/lib/types.ts` Product interface (specification only — no code change in this document):

```
eligibleForSponsorship: boolean   // default: false (opt-in per owner seal)
```

Set via a PATCH on `/api/products/[id]` by the product owner only.

#### F.3.B Composer product source (replace demo catalogue)

Current: `src/lib/live/sponsorship/demo/catalog.ts` (`DemoAdvertiser`) is the sole product source for the sponsor composer.

Target: the composer queries real Shop products with:
```
published === true
AND softDeletedAt IS NULL
AND purgedAt IS NULL
AND images.length >= 1
AND eligibleForSponsorship === true
```

Swap point: `src/lib/live/footer/eligible-products.ts:38-80` (already marked in code with "real catalogue will read from the Shop product table").

#### F.3.C Campaign product snapshot (new table)

Written at the `confirm` transition. **Immutable after write.**

```
campaign_product_snapshot {
  campaign_id      PK, FK → campaign
  snapshot_at      TIMESTAMPTZ
  product_id       FK → product        (informational; not source of truth)
  creator_id       FK → user
  shop_id          FK → shop
  title            text
  description      text
  image_urls       text[]              (frozen URLs)
  price_minor      integer
  currency         char(3)
  discount_pct     integer NULL
  original_price_minor  integer        (for Deals verification cross-check)
  rate_card_version    text            (already stored elsewhere; denormalised here)
  duration_days    integer             (already stored elsewhere; denormalised here)
}
```

Snapshot retention: owner decision (§F.8 Q4).

#### F.3.D Permission model

| Action | Permitted by |
|---|---|
| Create / edit a Product | Shop owner (creator) only |
| Toggle `eligibleForSponsorship` | Shop owner only |
| Query eligible products (sponsor composer) | Any authenticated advertiser |
| Write campaign + lock inventory | NEX server, triggered by advertiser action, bounded by creator approval |
| Approve campaign | Target creator only |
| Write snapshot | NEX server on `confirm` transition |
| Read snapshot | NEX server (campaign display); creator (own campaigns); advertiser (own campaigns); moderator (dispute) |

#### F.3.E Snapshot vs live Product divergence

If a creator edits the Product (price, image, title) after a campaign is confirmed:
- The live Product record updates.
- The snapshot does NOT update.
- The Live campaign renders from the snapshot. Viewers see the agreed product state, not the edited state.
- The Shop page renders from the live Product. Buyers see current state.

This resolves the "silent rewrite" risk and matches the existing booking state machine's product-id freezing (already tested at `src/lib/live/sponsorship/store/product-selection-survives.test.ts` ps-1..ps-4).

#### F.3.E.1 Draft UI copy — snapshot-vs-live divergence at tap-through (D7, 2026-12-25 r2 — DRAFT ONLY, no implementation)

Three divergence scenarios occur between the frozen snapshot shown in the Live sponsored card and the live Shop page reached on tap-through. The copy below is **draft only** per owner direction D7 and is **not authorised for implementation**. Final wording subject to design + legal review.

**Scenario A — product still exists, price / image / title changed.**

Shop page shows a soft banner above the product:

> *"The version of this product shown in the ad was captured when the ad was booked. The seller has since updated it. The current product details are shown below."*

No accusation of bait-and-switch; the sponsored-card state is honest about the commercial agreement at `confirmedAt`, and the Shop page is honest about today. No automatic refund trigger — the ad is not misleading because the snapshot is explicitly a frozen record of the agreed state.

**Scenario B — product soft-deleted or purged after `confirmedAt`.**

Tap-through target resolution:
- If `softDeletedAt` is set but the product is still retrievable for display: show the Shop page with a prominent unavailability notice; disable the add-to-basket / enquiry CTAs.
- If `purgedAt` is set and the product is no longer retrievable: redirect to the Shop's homepage (not a 404) with a top-of-page banner.

Banner copy (both sub-cases):

> *"This product is no longer available from this seller. The ad you tapped was booked when the product was listed; it has been removed since."*

Secondary line (both sub-cases):

> *"You can still browse this seller's other products below."* (links to the Shop homepage)

No metrics fabrication: the impression is still counted toward the campaign, but the tap is routed to the fallback target and recorded as a "snapshot-only" tap for internal reconciliation.

**Scenario C — Shop closed, suspended or seller account terminated after `confirmedAt`.**

If the Shop is in a non-public state (closed by creator, suspended by moderation, account terminated):
- The sponsored card continues rendering from the snapshot *only if* the campaign is not in a paused / moderation-review state. If the Shop suspension triggers a moderation review of the campaign, the state machine moves the campaign to `moderation_review` and no further impressions accrue.
- Tap-through target: NEX "sponsored campaign unavailable" page (not a 404 and not the suspended Shop page).

Banner copy on the unavailable page:

> *"The seller's Shop is not currently available. The ad you tapped was booked while the Shop was live. If you were in the middle of a purchase or conversation with the seller, please check your NEX Chat for context."*

No implication of wrongdoing by the seller. The campaign's downstream disposition (refund, pause, cancel) follows the sponsorship state machine, not the display-layer copy.

**Governance note.** These copy drafts assume the sponsorship state machine's `moderation_review` and `term_complete` paths handle the campaign-level consequences; the UI copy only governs what a viewer sees at the moment of divergence. No source edits, no UI implementation, no routing changes authorised by this draft.

### F.4 Sponsorship payment + creator compensation state diagram

Owner correction: creator approval is **mandatory**; inventory lock is **not placed before creator approval**; reservation is **expiring**.

```
[ advertiser_selects ]
    (creator, product, duration chosen in composer)
    │
    ▼
[ quote_prepared ]
    (NEX computes projected cost + split preview)
    │
    ▼
[ reservation_hold ]    ← inventory slot held with EXPIRY TIMER
    (slot soft-held for the creator + advertiser pair; other
     advertisers cannot claim the same slot while the hold is
     active; expires at reservation_expires_at)
    │
    ▼
[ creator_review ]      ← creator sees full offer, compensation
    │                     and all terms. Decision window has its
    │                     own timer (e.g. 48h).
    │
    ├── creator_declines  → reservation released, no campaign
    ├── reservation_expires → reservation released, no campaign
    └── creator_accepts
            │
            ▼
      [ advertiser_payment_pending ]
            (advertiser invoice sent; must pay within
             payment_window_hours or the reservation
             is released)
            │
            ├── payment_window_expires → reservation released
            │                            NO confirmed campaign
            │                            creator paid nothing
            └── payment_settled (Stripe webhook)
                    │
                    ▼
              [ moderation_review ]
                    (product + creative check against policy)
                    │
                    ├── moderation_rejected → full refund to advertiser
                    │                         NO confirmed campaign
                    │                         creator paid nothing
                    └── moderation_approved
                            │
                            ▼
                      [ confirm ]
                            (compound confirmed gate — all of:
                             creator_accepted, payment_settled,
                             moderation_approved. Snapshot written.
                             Split recorded as separate line items.
                             Inventory slot committed. confirmedAt
                             timestamp set — immutable.)
                            │
                            ▼
                      [ campaign_running ]
                            (impressions accrue per existing
                             page-view assignment; creator + NEX
                             revenue accrued. R funds held.
                             Creator holdback H held.)
                            │
                            ▼
                      [ term_complete ]
                            │
                            ├── dispute_opened → arbitration path
                            └── no_dispute (after dispute_window)
                                   │
                                   ▼
                          [ settlement ]
                                   (H released to creator;
                                    unused R allocated per policy — Q15)
```

Key changes vs current state machine:

| Current | Required by spec |
|---|---|
| `book` happens before creator sees the offer; inventory locked immediately | `reservation_hold` is soft and expiring; firm lock only after `creator_accepts` AND `payment_settled` AND `moderation_approved` |
| Three transitions: `payment_settled` → `moderation_approved` → `confirm` | Six transitions plus explicit creator consent step |
| `confirmedAt` set when all three transitions pass | `confirmedAt` set when all FIVE compound conditions pass (unchanged semantics, additional gates) |
| Single immutable rate-card version | Unchanged — already correct |
| Creator never pinged for approval | Creator receives in-app + Chat message, decision window enforced |

### F.5 Hire safety + evidence specification

#### F.5.A Scope

Hire takes no money. Chat holds evidence. Safety warnings exist. Nothing more.

#### F.5.B Pattern detection — three severity tiers (revised D8, 2026-12-25 r2)

Owner direction (D8): *"A phone number alone must not be treated as evidence of misconduct or an attempt to move an agreement off-platform. Use a neutral, proportionate Tier 1 reminder when a phone number appears without relevant off-platform context. Stronger warnings require additional contextual evidence."*

Revised tier table:

| Tier | Example patterns | Response |
|---|---|---|
| 1. Low (legitimate sharing) | portfolio URL, business website, Vcard, Instagram handle, "my work is at ...", **a phone number alone**, **a personal email alone**, "call me on +44 7xxx ...", "email me at ...@..." | **Neutral low-level reminder once per thread**, not a banner, not an accusation: *"Keeping your conversation and payments in NEX Chat preserves the evidence we hold for disputes."* No Report button at this tier (the normal per-message Report button remains available). Message passes through unchanged. |
| 2. Medium (contact exchange with off-platform context) | WhatsApp / Telegram / Signal / Line / WeChat link **combined with** scheduling or chat-continuation language ("let's move to WhatsApp to discuss", "DM me on Telegram"); phone number or email **combined with** "let's take this off NEX" / "continue there" / off-platform-channel keyword | Inline suggestion below message: *"Keep your agreement and evidence in NEX Chat — moving conversations off-platform loses dispute support."* Non-blocking. |
| 3. High (bypass intent with payment context) | "move payment to ...", "pay me outside NEX", "I'll give you my bank details on WhatsApp", urgency + off-platform + payment keywords combined | Banner above message: *"This request moves payment and evidence off NEX. We strongly recommend using an escrow service. Payment protection is provided by your chosen payment provider, not by NEX."* Includes **Report** button. Non-blocking. |

**Promotion rule (reclassification):**

- A bare phone number, bare email, or bare third-party-messenger link is **Tier 1**.
- The Tier 2 threshold requires the contact identifier **and** at least one off-platform-continuation keyword in the same message or the preceding two-message window.
- The Tier 3 threshold requires a payment-handling keyword **in addition to** the off-platform context.

Rationale: a creator sharing their phone number so a client can call them about scheduling is routine business communication and must not be flagged as a potential bypass. The presence of a phone number is a weak signal on its own; it only becomes meaningful alongside language that indicates intent to leave the NEX evidence layer.

Tier assignment: regex + keyword heuristics server-side, scoped to the message + preceding two-message window. No ML model required for v1.

No tier triggers deletion, suspension, or an accusation. Users retain full access to the message and sender. The Tier 1 reminder is shown **at most once per thread** to avoid becoming nagging copy; it is explicitly framed as information about NEX's dispute-support, not as a correction of the user's behaviour.

#### F.5.C Reporting pathway

- Report button present on every message.
- Captures: message id, thread id, message text, reporter id, selected reason (spam / payment-bypass / abuse / impersonation / other), free-text note.
- Routes to moderation queue.
- Reporter sees a confirmation; no information about the sender's account status is exposed.
- Moderation can: dismiss, warn sender, suspend sender (existing workflows).

#### F.5.D Evidence preservation

- Standard chat retention applies.
- Attachment retention per existing attachment spec.
- **Hire agreement export:** button on a Hire-labeled thread that produces a PDF-style summary of messages + attachments for either party. Not sealed; design later.
- Deleted messages (soft-deleted by user) remain available to moderation per existing `deletedForEveryoneAt` field (`src/lib/types.ts:554-555`).

#### F.5.E Honest-disclosure UI text

Mandatory copy to appear in Hire onboarding + the medium/high tier banners:

> *"Payment protection on Hire is provided by your chosen payment provider, not by NEX. If you move payment off NEX Chat, you also move away from the evidence we keep for disputes."*

No language implying NEX guarantees Hire payment outcomes.

### F.6 Existing implementation vs required work matrix

Grounded against `D:\nx` as of 2026-12-25. Audit by Claude 1; **independent verification by Claude B required** before implementation authority.

| Capability | Status in `D:\nx` | File reference | Required work |
|---|---|---|---|
| Shop product model | Exists | `src/lib/types.ts:309-384` | Add `eligibleForSponsorship: boolean` field |
| Product create API + 5-free cap | Exists, live | `src/app/api/products/route.ts:164-194` | Add PATCH for eligibility toggle |
| Product eligibility predicate | Exists | `src/lib/live/footer/eligibility.ts:21-42` | Extend to include `eligibleForSponsorship` check |
| Sponsor composer product source | DEMO only | `src/lib/live/sponsorship/demo/catalog.ts` | Replace with real Shop query via swap point at `src/lib/live/footer/eligible-products.ts:38-80` |
| Sponsorship state machine | Exists | `src/lib/live/sponsorship/store/` | Add `reservation_hold`, `creator_review`, `advertiser_payment_pending` states; expiring reservations; creator-consent gate |
| Rate-card version locking | Exists, tested | `src/lib/live/sponsorship/store/product-selection-survives.test.ts` | None (preserve) |
| Campaign product snapshot | **Does not exist** | — | New table + write at `confirm` transition + read path for Live campaign render |
| Four-way money split line items | **Does not exist** | — | Add `nex_revenue_minor`, `creator_comp_gross_minor`, `creator_holdback_minor`, `ops_reserve_minor`, `processing_minor`, `vat_minor` to confirmed campaign record |
| Creator-approval UI + notification | **Does not exist** | — | Creator receives Chat message + in-app notification with accept/decline/counter |
| Reservation expiry timer | **Does not exist** | — | Server-side scheduled job / lazy expiry on read |
| Existing Shop subscription slots | Staged `available: false` | `src/lib/billing/catalog.ts:162-213` | Owner seal on prices + VAT + activation gate |
| Business tier (EUR) | Exists, live | `src/lib/billing/catalog.ts:137-160` | No change |
| Translator subscription | Exists, live | `src/lib/billing/catalog.ts:215-245` | No change |
| Link Page tiers | Exist, staged | `src/lib/billing/catalog.ts:329-410` | No change — distinct from Shop tiers |
| Stripe test-mode gate | Exists | `src/lib/server/stripe.ts:24-46` | No change until payment architecture approved |
| Honest tipping gate | Exists | `src/app/api/live/tip/route.ts:70` | No change — model for how sponsorship should gate pre-approval |
| Entitlement resolver + grace | Exists | `src/lib/server/entitlement-resolver.ts`, `src/lib/billing/capabilities.ts` | No change |
| Return-to-feed DEMO banner | Exists (this session) | `src/components/live/sponsorship/SponsorConfirmedBanner.tsx` | No change |
| `creator_hire` feed tab | Exists, dimmed | `src/app/api/live/feed/route.ts:54-58`, `src/components/live/FeedTabs.tsx:25,36` | No change until Hire backend lands |
| Hire services model | **Does not exist** | — | Greenfield — services, proposals, agreements, workrooms |
| Hire listings surface | **Does not exist** | — | Greenfield — likely under Creators-tab filter or separate route |
| Chat off-platform detection | **Does not exist** | — | New: three-tier pattern detector + banners + reporting |
| Chat safety banner | **Does not exist** | — | New: medium/high tier UI + copy |
| Hire agreement export | **Does not exist** | — | New: PDF-style summary generator |
| Three-surface header (Live / Creators / Deals) | **Does not exist** | — | New: top-nav redesign; `/creators` + `/deals` routes |
| `/creators` discovery grid | **Does not exist** | — | New: full route + grid + filters incl. "Available for hire" |
| Paid-visibility policy | **Does not exist** | — | Separate transparent-pricing policy, if ever introduced |
| Dispute flow | **Does not exist** | — | New: structured dispute submission + resolution path |
| Reserve ledger (segregated client-money) | **Does not exist** | — | New: segregated balance + accounting double-entry |

### F.7 Outstanding legal, tax and payment dependencies

| Dependency | Status | Resolution requires |
|---|---|---|
| Stripe-Indonesia block | Active | NEX UK/EU/US entity decision OR Payoneer/Wise/Xendit integration OR waiting for Stripe ID enablement |
| UK VAT + EU OSS / IOSS registration (was "VAT MOSS", corrected D6 r2) | Not resolved | Tax advisor; decide registration jurisdiction(s) under the sealed NEX entity (Q22); build invoicing + reverse-charge logic. Terminology correction in §E.6 does not confirm NEX's tax registrations |
| NEX entity jurisdiction (new Q22, r2) | Not resolved | Owner decision upstream of Q10, Q11, §F.2.D, §E.6 |
| Insolvency / wind-down handling of `R` and `H` (new Q23, r2) | Not resolved | Legal review under Q22 and Q2; differs materially by custody model (§F.2.E insolvency table) |
| Creator-holdback `H` tax recognition timing (new Q24, r2) | Not resolved | Tax advisor; recognition point for creator income varies by jurisdiction; H must not be adopted until resolved |
| Creator payout provider per jurisdiction | Not resolved | Policy + legal: Payoneer / Wise / Xendit / Stripe Connect per creator country |
| Creator KYC / identity verification | Not resolved | Required before any payout above threshold; integrate verification provider |
| Client-money / escrow regulation compliance | Not resolved | Legal review of FCA client-money rules (UK) / equivalent in other jurisdictions; required before reserve/holdback goes live |
| Chargeback + refund policy | Not resolved | Define: refund window; partial-performance refund rules; chargeback-loss allocation between NEX reserve, creator, and advertiser |
| Sponsorship dispute mechanism | Not resolved | Define: "under-delivery" definition (NEX never promises impressions — what IS the floor?); creator-side dispute (advertiser didn't pay, moderation issue); timeline; arbitration |
| Hire dispute mechanism | Not resolved | NEX advisory role only, since NEX doesn't hold money; define help-centre guidance + reporting routes |
| Advertising-regulation compliance | Not resolved | UK ASA + EU DSA: sponsored content labelling; Deals price-history already addressed under separate seal |
| EU Platform-to-Business Regulation (P2B 2019/1150) | Not resolved | Mandatory T&Cs disclosure for platforms intermediating B2B commerce; sponsorship split rules must be publicly disclosed |
| Creator contracts | Not resolved | Terms of service for creator sponsorship participation; commission acceptance; payout terms |
| Advertiser contracts | Not resolved | T&Cs for ad booking; no-guarantee disclosure; refund policy; data handling |
| Data-protection compliance (GDPR / UK GDPR) | Partial | Existing NEX surfaces; ensure new sponsorship + Hire + Chat-safety flows have lawful basis + retention policy |
| Shop merchant-of-record question | Not resolved | Creators sell direct in theory, but which entity collects the card payment? If NEX is on the payment page, NEX is the payment facilitator and that has regulatory consequences |

Every item above is **owner-decision territory** or requires an external advisor. None are in Claude's authority to seal.

### F.8 Explicit decisions requiring owner approval — decision register

Numbered for traceability. Status column: **CLOSED** = owner-sealed and non-reopening; **OPEN** = awaiting owner decision; **DEPENDENT** = cannot be decided until a named upstream OPEN item is sealed.

| # | Status | Decision | Current position |
|---|---|---|---|
| Q1 | **CLOSED 2026-12-25** | Sponsorship allocation rule | **OWNER-SEALED: 65 % creator / 30 % NEX / 5 % reserve, applied to distributable base `B = G − V − P`. Allocation does not vary by subscription tier, creator status, promotional package or negotiated rate card. Three allocations separately recorded and auditable. Early-Bird 3-month rate lock preserved.** Do not reopen while resolving Q2. |
| Q2 | **OPEN — DIRECTION GIVEN 2026-12-25** | Reserve legal, custody and accounting structure | **Owner direction:** NEX must not treat the reserve as operational revenue or freely available cash. Investigate independently safeguarded custody, including segregated client-money accounts and third-party escrow. Restricted-use accrual on NEX balance sheet is **not** the preferred direction. Legal + accountancy approval mandatory before any real sponsorship money is collected. The sealed 65 / 30 / 5 is an allocation rule, **not** authority to spend `R`. |
| Q3 | **OPEN — PATH A DIRECTION 2026-12-25 r2** | Shop subscription reconciliation (nexapp historical seals vs NX catalogue drift) | **Owner direction D3:** Path A selected as the preferred design direction — adopt the existing single-tier Shop subscription model (nexapp-sealed €4.99 / £4.99 / $4.99 / Rp 89,000, 10 products, Vault bundled, 0 % commission, Themes+ as a separate SKU). Do NOT introduce Shop Plus or Shop Pro. Before Path A is treated as final, the spec must document — with NX citations — regional prices + currencies, product limits, Vault entitlement + capacity, Chat Themes entitlement, Themes+ treatment, and existing NX customer promises + catalogue entries (§E.8.4.a – §E.8.4.h). nexapp and nx remain separate projects: nexapp decisions are prior art, not automatic NX authority. No billing, package or subscription activation. |
| Q4 | OPEN | Snapshot retention period after campaign end | Proposed: 6 months minimum (dispute window + audit). |
| Q5 | OPEN | Reservation hold window duration | Proposed: 10-minute soft hold during review; 48 h creator decision; 24 h advertiser payment. |
| Q6 | OPEN | "Available for sponsorship" default per product | Opt-in (per owner direction). |
| Q7 | OPEN | Paid Creators-tab visibility | NOT bundled into any subscription; separate transparent-pricing policy if ever introduced. Never applies to Deals. |
| Q8 | OPEN | Three-surface header (Live / Creators / Deals) commitment | Approve as top nav OR keep hamburger directory until Hire backend lands. |
| Q9 | OPEN | Off-platform detection patterns + three tiers (§F.5.B) | Owner-review the tiered pattern set and escalation copy. |
| Q10 | OPEN | Payment provider per jurisdiction | Proposed: Stripe UK + Payoneer / Wise / Xendit for Indonesian payouts. Stripe-Indonesia blocker still binds. |
| Q11 | OPEN | VAT registration jurisdiction(s) — UK VAT + EU OSS / IOSS (terminology corrected D6 r2) | Pending tax advisor + Q22 entity jurisdiction. |
| Q12 | OPEN | Sponsorship dispute mechanism + "under-delivery" floor | Define "under-delivery" and refund policy. |
| Q13 | **ANSWERED by §A.1 invariant #7 (tightened D9 r2)** | Hire commission (0 %) — status | §A.1 invariant #7 establishes **0 % NEX commission on Hire engagements as a permanent invariant**, parallel to invariant #6. NEX does not collect, hold, route, custody or take a percentage of any Hire payment. Any future adjustment requires a fresh owner seal of the invariant, not merely a Q13 revisit. Retained in the register for history. |
| Q14 | DEPENDENT on Q3 | Relationship Shop subscription ↔ `link_page_creator_monthly` | Independent entitlement families (preserve both) OR consider bundle — cannot be answered until Q3 is sealed. |
| Q15 | DEPENDENT on Q2 | Reserve unused-portion disposition at term close | Roll into reserve pool? Creator-benefit fund? Return to advertiser? Depends on Q2 custody model. |
| Q16 | **ANSWERED by §E.8** (sub-decisions moved to Q3) | Historical Creator subscription reconciliation | §E.8 presents the audited nexapp seals and the NX catalogue drift. Residual decisions: port / adapt / supersede — folded into Q3. |
| Q17 | OPEN | Annual-plan introduction | Not in v1 OR 15–20 % annual discount. |
| Q18 | DEPENDENT on Q2 | Chargeback-loss allocation policy | Reserve `R` absorbs first; thereafter TBD — depends on Q2 custody model. |
| Q19 | OPEN | "Under-delivery" definition for sponsorship | NEX never promises impressions; what constitutes failure of performance by NEX? |
| Q20 | OPEN | Dispute arbitration body | Internal NEX moderation OR external arbitration service for high-value disputes. |
| Q21 | OPEN | Minimum campaign value threshold | Below which KYC-lite is skipped? |
| Q22 | **OPEN (new, D4 2026-12-25 r2)** | NEX entity jurisdiction | Where NEX is incorporated and tax-resident. Upstream of Q10 (payments), Q11 (VAT), §F.2.D presentation, §E.6 VAT handling and §F.2.E custody regime selection. Candidate jurisdictions: UK (FCA CASS 7 route), EEA member state (PSD2 / EMD2 route), US (state money-transmitter route) — each has different downstream regulatory + tax consequences. Must be sealed before any real sponsorship money is collected. |
| Q23 | **OPEN (new, D4 2026-12-25 r2)** | NEX insolvency / wind-down handling for reserve `R` and holdback `H` | Segregated client-money protects `R` and `H` from NEX creditors; restricted-use accrual does not (captured by creditor waterfall); third-party escrow depends on the escrow agreement. Advertiser- and creator-facing disclosure differs materially by model (§F.2.E insolvency table). DEPENDENT on Q2 custody model, but surfacing it separately prevents it being silently rolled into Q2. |
| Q24 | **OPEN (new, D4 2026-12-25 r2)** | Creator holdback `H` tax recognition timing | When does `H` become taxable creator income — at `confirmedAt`, at `term_complete`, or on actual release? Varies by jurisdiction + creator residency + custody model. Holdback must NOT be adopted until Q24 is resolved; the within-creator-share timing split remains a design proposal, not sealed. |
| Q25 | **OPEN (new, D4 2026-12-25 r2)** | Deterministic rounding policy for the 65 / 30 / 5 ledger allocation | Four candidate methods proposed at §F.2.G (M1 residual-to-reserve half-up; M2 residual-to-reserve banker's; M3 residual-to-NEX half-up; M4 largest-remainder). All methods preserve the sealed ratios exactly; they differ in which allocation absorbs the ±1 minor-unit rounding residual and in long-run drift characteristics. Must be sealed before any ledger write. Does **not** change the sealed 65 / 30 / 5. |

Legend: sealed decisions bind downstream work; OPEN items need owner input; DEPENDENT items unblock as their named prerequisite seals; ANSWERED items are resolved by an upstream seal or spec section.

---

## Section G. BUILT / WIRED / VERIFIED / REMAINING / BLOCKED

### BUILT
- This specification document (`docs/product/research/commercial-architecture/NEX-COMMERCIAL-ARCHITECTURE-v1.md`), revised to r2 on 2026-12-25 per owner D1–D9.
- Subscription-overlap matrix grounded against `src/lib/billing/catalog.ts`.
- Worked sponsorship-split examples at two scales **(r2: three Stripe-fee scenarios per example; reconciliation residual explicitly shown; NEX entity-jurisdiction assumption labelled)**. Sealed allocation vs illustrative holdback clearly distinguished.
- State diagram with mandatory creator-approval step and expiring reservations.
- Three-tier Hire safety model with proportionate escalation **(r2: phone-number-alone reclassified to Tier 1 neutral reminder per D8)**.
- Implementation-vs-required-work matrix grounded against `D:\nx` code paths (29 `file:line` rows, independently verified by Claude B).
- Legal / tax / payment dependency list **(r2: VAT MOSS → UK VAT + EU OSS/IOSS per D6; entity-jurisdiction + insolvency + H tax-timing rows added)**.
- 25 open / sealed / dependent / answered decisions catalogued; decision register with CLOSED / OPEN / DEPENDENT / ANSWERED status (§F.8) **(r2: +Q22 entity jurisdiction, +Q23 insolvency, +Q24 H tax timing, +Q25 rounding policy per D4; Q3 narrowed to Path A per D3; Q13 answered by §A.1 invariant #7 per D9)**.
- Historical Creator-subscription reconciliation against audited nexapp memory seals (§E.8) **(r2: §E.8.4 Path A direction + §E.8.4.a–.h NX-specific entitlement reconciliation items)**.
- Claude B independent verification brief (`docs/product/research/commercial-architecture/CLAUDE-B-VERIFICATION-BRIEF.md`).
- Claude B independent verification result (`docs/product/research/commercial-architecture/CLAUDE-B-VERIFICATION-RESULT.md`), produced 2026-12-25; verdict counts: 42 VERIFIED / 9 DISPUTED / 5 UNVERIFIED / 17 MISSING / 15 BLOCKER (S1 × 4, S2 × 4, S3 × 4, S4 × 3).
- §F.2.E reserve-custody jurisdictional-regime table + insolvency-scenario table (r2, per D2 docs — illustrative only, no legal engagement authorised).
- §F.2.G deterministic ledger-rounding method candidates (M1–M4) (r2, per D5 — not sealed).
- §F.3.E.1 draft snapshot-vs-live divergence UI copy (r2, per D7 — DRAFT ONLY, no implementation).

### SEALED (owner)
- **Q1 (2026-12-25 r1) — sponsorship allocation.** 65 % creator / 30 % NEX / 5 % reserve of distributable base `B = G − V − P`. Invariant across subscription tier, creator status, promotional package and negotiated rate card. Three allocations separately recorded and auditable. Early-Bird 3-month rate-lock preserved. **Unchanged in r2.**
- **§A.1 invariant #6 (2026-12-25 r1) — 0 % NEX commission on creator Shop product sales.** Permanent competitive moat.
- **§A.1 invariant #7 (2026-12-25 r2 per D9) — 0 % NEX commission on Hire engagements.** NEX does not collect, hold, route, custody or take a percentage of any Hire payment. Permanent, parallel to invariant #6.

### OWNER-STATED DIRECTIONS (owner, 2026-12-25) — not full seals, bind the solution space
- **Q2 direction (r1).** Reserve is not NEX operational revenue; custody must be independently safeguarded (segregated client-money or third-party escrow; restricted-use accrual disfavoured); legal + accountancy approval mandatory before any real sponsorship money collection. **Reconfirmed in r2 per D2.**
- **Q3 direction — Path A (r2 per D3).** Adopt the single-tier nexapp Shop model as the NX design direction, subject to a precise NX-specific entitlement + catalogue reconciliation (§E.8.4.a – §E.8.4.h). No Shop Plus / Shop Pro. No billing activation. nexapp decisions are prior art, not automatic NX authority.
- **Claude B independent verification — ACCEPTED (r2 per D1).** The audit is the verification record. It does **not** mean the specification is implementation-ready. The 15 catalogued blockers remain real blockers.

### WIRED
Nothing is wired. This is specification only. The document is not referenced from any source file and is not loaded by any runtime. The sealed Q1 allocation is a ledger rule for future implementation; it does not activate on merge.

### VERIFIED
- Claude-1 self-audit of `D:\nx` current state — confirmed by targeted reads of `catalog.ts`, `types.ts`, state-machine tests, `/api/products`, Stripe gate file.
- Claude-1 reconciliation of nexapp historical seals (`project_nex_launch_pricing_2026_10_20`, `project_nex_scope_reduction_sealed_2026_11_06`, `project_nex_trial_decision_2026_11_08`, `project_nex_themes_plus_sealed_2026_11_13`, `design_nex_packages_indonesia_launch_2026_09_27`) against current NX catalogue — findings in §E.8.
- **Claude B independent verification (2026-12-25 r2) — ACCEPTED by owner as the verification record.** Headline: adequate with corrections, NOT implementation-ready. Verdict counts: 42 VERIFIED / 9 DISPUTED / 5 UNVERIFIED / 17 MISSING / 15 BLOCKER. All 29 §F.6 `file:line` rows verified. Material findings addressed in r2 via D5 (presentation fixes, Stripe-fee range, entity-jurisdiction assumption), D6 (VAT terminology), D4 (four new OPEN Qs), D9 (Q13 / §A.1 reconciliation). Residual findings tracked as Q22–Q25 (OPEN) and the §G BLOCKED list.

### REMAINING
- Owner decision on OPEN items in §F.8 (Q2, Q4–Q12, Q17, Q19–Q25).
- Owner decision on Q3 NX-specific entitlement reconciliation per §E.8.4.a–.h (Path A direction given; reconciliation items not yet authored).
- Owner decision on Q25 deterministic rounding method (M1 / M2 / M3 / M4 per §F.2.G).
- Tax advisor engagement (§F.7) — **not authorised by r2**.
- Legal review of reserve structure (§F.2.E, §F.7) — mandatory before any real sponsorship money is collected; **not authorised by r2**.
- Tax advisor engagement for Q24 holdback tax timing — **not authorised by r2**.
- NX-specific authoring of §E.8.4.a–.h sub-sections (price per market, product cap, Vault capacity, Chat Themes treatment, Themes+ parameters, promise reconciliation, Indonesia activation path, catalogue-edit staging).

### BLOCKED

**S1 — must resolve before any real money collection:**
- Any real sponsorship money collection until Q2 custody model is sealed + legal / accounting sign-off is in hand.
- NEX entity jurisdiction decision (Q22) required before Q10 (payments), Q11 (VAT), and §F.2.D accuracy.
- Any IDR-denominated Shop activation (Stripe-Indonesia blocker + Q10).
- Any advertiser-facing disclosure of reserve safety is an over-claim while Q2 is open.

**S2 — must resolve before implementation authority:**
- No implementation authority granted by r2. The owner must clear the verification record and the OPEN decisions independently.
- No Shop subscription activation until Q3 NX-specific reconciliation (§E.8.4.a–.h) is sealed under the Path A direction.
- Creator holdback `H` must not be adopted until Q24 (creator-income tax recognition timing) is resolved.
- Dispute operator vs content moderator role separation in §F.3.D must be resolved before the permission matrix can be implemented.

**S3 — must resolve before the item it blocks ships:**
- Deterministic rounding policy (Q25) must be sealed before any ledger write.
- Snapshot-vs-live divergence UI copy (§F.3.E.1 drafts) must be finalised before any post-confirm product edits are permitted.
- Fallback behaviour for soft-deleted / purged products and closed / suspended Shops after `confirmedAt` must be finalised under §F.3.E.1.
- Hire Tier 1 reminder copy (§F.5.B revised) must be user-tested for tone before any live detector ships.

**S4 — flag only (documentation / presentation):**
- `V` pass-through purity — input-VAT recovery treatment not yet assessed in §F.2 (Q11 / Q22 territory).
- R2 storage cost in §E.5 (~£0.011 vs public ~£0.012 per GB-month) immaterial at scale, not pristine.
- Fairness trade-off at small vs large campaign values — presented in Claude B §1.7; owner accepted the trade-offs by sealing Q1.

**Standing blocks carried forward:**
- Any migration authoring, including draft migrations.
- Any live commercial activation of staged packages in `catalog.ts`.
- Any spending or treasury handling of the sealed 5 % reserve `R` until Q2 is sealed. **Allocation is sealed; disposition is not.**
- Any Hire backend construction until owner seal of §F.5.
- Any Creators-tab top-nav change until owner seal of Q8.
- Any Shop tier-split work (Shop Plus / Shop Pro) under the Q3 Path A direction.

---

## Section H. Appendix — doctrinal statement

The business model behind this specification is:

> **NEX earns from infrastructure, not from a creator's own customers.**
>
> Three independent engines — Shop (subscription + storage), Live (sponsorship split), Hire (external payment + creator tools) — each earn by providing valuable infrastructure. None of them requires taking a percentage of a creator's own transaction with their own customer. That is the structural difference between NEX and every incumbent platform.

This is the single sentence any future contributor should test their proposals against. If a proposal requires taking a percentage from a creator's own Shop customer, it violates the foundation and should be rejected.

---

*End of specification v1 (revision r2, 2026-12-25). Claude B independent verification accepted as record (D1). Awaiting owner review of the OPEN questions (Q2, Q4–Q12, Q17, Q19–Q25), NX-specific §E.8.4.a–.h entitlement reconciliation under the Path A direction, Q25 rounding-method selection, and separate authorisation for legal / tax / accounting engagement. No implementation authorised.*
