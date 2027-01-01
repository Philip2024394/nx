/**
 * eligibility — audited truth table for the 4 commercial destinations.
 *
 * Sealed 2027-01-01. Any regression that silently promotes a product
 * into a destination it didn't configure — or demotes one that did —
 * fails here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  destinationsForProduct,
  filterByDestination,
  isBusinessEligibleForFindLocal,
  isEligibleForDropship,
  isEligibleForPrivateLabel,
  isEligibleForResellerOpportunity,
  isEligibleForRetail,
  isEligibleForWholesale,
  resolveCommercialModes,
} from './eligibility.ts';
import type { CommercialModes } from './commercial-modes.ts';

// ─── Retail ────────────────────────────────────────────────────────

test('retail: default (no commercialModes field) is retail-eligible', () => {
  assert.equal(isEligibleForRetail({}), true);
  assert.equal(isEligibleForRetail({ commercialModes: null }), true);
  assert.equal(isEligibleForRetail({ commercialModes: undefined }), true);
});

test('retail: explicit retail.enabled=false drops the product', () => {
  const modes: CommercialModes = { retail: { enabled: false } };
  assert.equal(isEligibleForRetail({ commercialModes: modes }), false);
});

test('retail: explicit retail.enabled=true is eligible', () => {
  const modes: CommercialModes = { retail: { enabled: true } };
  assert.equal(isEligibleForRetail({ commercialModes: modes }), true);
});

// ─── Wholesale ─────────────────────────────────────────────────────

test('wholesale: absent wholesale config is NOT eligible', () => {
  assert.equal(isEligibleForWholesale({}), false);
});

test('wholesale: enabled but empty (no MOQ/tiers/RFQ) is NOT eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    wholesale: {
      enabled: true,
      moq: null,
      tiers: [],
      packNote: null,
      deliveryTerms: null,
      leadTime: null,
      acceptsRfq: false,
    },
  };
  assert.equal(isEligibleForWholesale({ commercialModes: modes }), false);
});

test('wholesale: enabled + MOQ is eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    wholesale: {
      enabled: true,
      moq: 10,
      tiers: [],
      packNote: null,
      deliveryTerms: null,
      leadTime: null,
      acceptsRfq: false,
    },
  };
  assert.equal(isEligibleForWholesale({ commercialModes: modes }), true);
});

test('wholesale: enabled + tiers is eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    wholesale: {
      enabled: true,
      moq: null,
      tiers: [{ minQty: 10, maxQty: 49, unitPriceMinor: 2100 }],
      packNote: null,
      deliveryTerms: null,
      leadTime: null,
      acceptsRfq: false,
    },
  };
  assert.equal(isEligibleForWholesale({ commercialModes: modes }), true);
});

test('wholesale: enabled + RFQ-only is eligible (quote-only listing)', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    wholesale: {
      enabled: true,
      moq: null,
      tiers: [],
      packNote: null,
      deliveryTerms: null,
      leadTime: null,
      acceptsRfq: true,
    },
  };
  assert.equal(isEligibleForWholesale({ commercialModes: modes }), true);
});

// ─── Dropship ──────────────────────────────────────────────────────

test('dropship: absent config is NOT eligible', () => {
  assert.equal(isEligibleForDropship({}), false);
});

test('dropship: enabled but does NOT dispatch direct → NOT eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    dropship: {
      enabled: true,
      dispatchesDirect: false,
      destinations: ['GB'],
      dispatchTime: null,
      resellerPriceMinor: null,
      neutralPackaging: false,
      imageryLicensed: false,
    },
  };
  assert.equal(isEligibleForDropship({ commercialModes: modes }), false);
});

test('dropship: direct dispatch but no destinations → NOT eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    dropship: {
      enabled: true,
      dispatchesDirect: true,
      destinations: [],
      dispatchTime: null,
      resellerPriceMinor: null,
      neutralPackaging: false,
      imageryLicensed: false,
    },
  };
  assert.equal(isEligibleForDropship({ commercialModes: modes }), false);
});

test('dropship: enabled + direct + destinations → eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    dropship: {
      enabled: true,
      dispatchesDirect: true,
      destinations: ['GB', 'IE'],
      dispatchTime: 'Next business day',
      resellerPriceMinor: 1800,
      neutralPackaging: true,
      imageryLicensed: true,
    },
  };
  assert.equal(isEligibleForDropship({ commercialModes: modes }), true);
});

// Cross-mode guardrail — wholesale-only is NOT dropship.
test('dropship: wholesale-enabled product is NOT auto-eligible for dropship', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    wholesale: {
      enabled: true,
      moq: 10,
      tiers: [],
      packNote: null,
      deliveryTerms: null,
      leadTime: null,
      acceptsRfq: true,
    },
  };
  assert.equal(isEligibleForDropship({ commercialModes: modes }), false);
});

// ─── Reseller opportunity ──────────────────────────────────────────

test('reseller: absent config is NOT eligible', () => {
  assert.equal(isEligibleForResellerOpportunity({}), false);
});

test('reseller: enabled + neither role flagged → NOT eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    reseller: {
      enabled: true,
      acceptsResellers: false,
      acceptsDistributors: false,
      minimumPurchase: null,
      territory: null,
      applicationRequired: true,
    },
  };
  assert.equal(isEligibleForResellerOpportunity({ commercialModes: modes }), false);
});

test('reseller: distributor-only is eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    reseller: {
      enabled: true,
      acceptsResellers: false,
      acceptsDistributors: true,
      minimumPurchase: null,
      territory: null,
      applicationRequired: true,
    },
  };
  assert.equal(isEligibleForResellerOpportunity({ commercialModes: modes }), true);
});

// ─── Private label ─────────────────────────────────────────────────

test('privateLabel: enabled but branding unavailable → NOT eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    privateLabel: {
      enabled: true,
      customBrandingAvailable: false,
      minRun: 500,
      productionLead: null,
      quotationRequired: true,
    },
  };
  assert.equal(isEligibleForPrivateLabel({ commercialModes: modes }), false);
});

test('privateLabel: enabled + branding available → eligible', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    privateLabel: {
      enabled: true,
      customBrandingAvailable: true,
      minRun: 500,
      productionLead: '6–8 weeks',
      quotationRequired: true,
    },
  };
  assert.equal(isEligibleForPrivateLabel({ commercialModes: modes }), true);
});

// ─── destinationsForProduct combined ───────────────────────────────

test('destinations: retail-only product (manufacturer example from prompt)', () => {
  // The scaffolding tool belt example: retail + wholesale + distributor,
  // dropship DISABLED, private-label DISABLED.
  const modes: CommercialModes = {
    retail: { enabled: true },
    wholesale: {
      enabled: true,
      moq: 10,
      tiers: [
        { minQty: 10, maxQty: 49, unitPriceMinor: 2100 },
        { minQty: 50, maxQty: null, unitPriceMinor: 1800 },
      ],
      packNote: null,
      deliveryTerms: null,
      leadTime: null,
      acceptsRfq: true,
    },
    reseller: {
      enabled: true,
      acceptsResellers: false,
      acceptsDistributors: true,
      minimumPurchase: null,
      territory: null,
      applicationRequired: true,
    },
  };
  const out = destinationsForProduct({ commercialModes: modes });
  assert.deepEqual(out, ['retail', 'wholesale']);
  // Crucially NOT in source/dropship.
  assert.equal(out.includes('source'), false);
});

test('destinations: retail + dropship + reseller product', () => {
  const modes: CommercialModes = {
    retail: { enabled: true },
    dropship: {
      enabled: true,
      dispatchesDirect: true,
      destinations: ['GB', 'IE', 'FR'],
      dispatchTime: '2 days',
      resellerPriceMinor: 1800,
      neutralPackaging: true,
      imageryLicensed: true,
    },
    reseller: {
      enabled: true,
      acceptsResellers: true,
      acceptsDistributors: false,
      minimumPurchase: null,
      territory: null,
      applicationRequired: false,
    },
  };
  const out = destinationsForProduct({ commercialModes: modes });
  assert.deepEqual(out, ['retail', 'source']);
});

test('destinations: trade-only line (retail disabled, wholesale enabled)', () => {
  const modes: CommercialModes = {
    retail: { enabled: false },
    wholesale: {
      enabled: true,
      moq: 100,
      tiers: [],
      packNote: 'Cartons of 12',
      deliveryTerms: null,
      leadTime: '2 weeks',
      acceptsRfq: true,
    },
  };
  const out = destinationsForProduct({ commercialModes: modes });
  assert.deepEqual(out, ['wholesale']);
});

// ─── filterByDestination ───────────────────────────────────────────

test('filterByDestination: plain retail product passes retail but not wholesale', () => {
  const retailPass = filterByDestination('retail');
  const wholesalePass = filterByDestination('wholesale');
  const p = {}; // default retail-only
  assert.equal(retailPass(p), true);
  assert.equal(wholesalePass(p), false);
});

// ─── Business-level Find Local ─────────────────────────────────────

test('find-local: no business → false', () => {
  assert.equal(isBusinessEligibleForFindLocal(null), false);
  assert.equal(isBusinessEligibleForFindLocal(undefined), false);
});

test('find-local: no coordinates → false', () => {
  assert.equal(isBusinessEligibleForFindLocal({}), false);
  assert.equal(isBusinessEligibleForFindLocal({ latitude: null, longitude: null }), false);
});

test('find-local: partial coordinates → false', () => {
  assert.equal(isBusinessEligibleForFindLocal({ latitude: 51.5, longitude: null }), false);
  assert.equal(isBusinessEligibleForFindLocal({ latitude: null, longitude: -0.1 }), false);
});

test('find-local: real coordinates → true', () => {
  assert.equal(
    isBusinessEligibleForFindLocal({ latitude: 51.5074, longitude: -0.1278 }),
    true,
  );
});

test('find-local: out-of-range coordinates → false', () => {
  assert.equal(isBusinessEligibleForFindLocal({ latitude: 91, longitude: 0 }), false);
  assert.equal(isBusinessEligibleForFindLocal({ latitude: 0, longitude: 181 }), false);
});

// ─── Resolve round-trip ────────────────────────────────────────────

test('resolveCommercialModes normalises missing modes to safe default', () => {
  const out = resolveCommercialModes({});
  assert.deepEqual(out, { retail: { enabled: true } });
});

test('resolveCommercialModes sanitises corrupt input', () => {
  const out = resolveCommercialModes({
    commercialModes: 'oops' as never,
  });
  assert.deepEqual(out, { retail: { enabled: true } });
});
