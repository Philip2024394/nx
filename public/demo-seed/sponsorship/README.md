# NEX Live — Sponsorship demo seed

Owner-sealed DEMO assets for the three advertising SKUs (Shop Shelf,
Early Bird Creator Sponsorship, Free Shop Discovery).

## Hard rules

- **DEMO only.** No real campaigns. No real payments. No real creator
  payouts. Every record in `manifest.json` carries `"__demo": true`.
- **Gated** by `NEX_LIVE_DEMO=1`. If the env flag is off, the manifest
  is not consumed and the sponsor shelf renders empty invitation slots
  only.
- **Separate manifest** from the real `/public/demo-seed/live/` feed
  content — never co-mingled with live feed posts.
- Illustrative prices only. Currency not asserted anywhere in the
  shipped UI. The owner approves currency, regional pricing and
  commercial terms separately before any real sale.

## Files

- `manifest.json` — demo advertisers, featured products, confirmed
  campaigns (Shop Shelf + Early Bird Creator + Free Discovery).
- `images/` — advertiser Shop-card images (1200×628) and featured
  product thumbnails. Owner-sourced; placeholder copy is tagged in
  the manifest with `"placeholder": true` until final assets land.

## Governance

See `src/lib/live/sponsorship/config.ts` for the full `SPONSORSHIP_GOVERNANCE`
flag set. Shipping is gated by the Stripe Indonesia cross-border
exclusion — this seed is for product demonstration only.
