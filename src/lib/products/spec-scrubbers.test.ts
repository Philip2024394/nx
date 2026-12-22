// src/lib/products/spec-scrubbers.test.ts
//
// Cover the four admin-only key scrubbers + the composed
// `scrubPublicSpec` chain. These are LOAD-BEARING SECURITY tests —
// a regression that allows any of `__wholesale`, `__competitor_research`,
// `__landed_cost`, `__xrated_category` to reach buyers is a disclosure
// defect, not a UX bug. Authored 2026-12-22.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stripWholesaleFromSpec,
  scrubCompetitorResearchFromSpec,
  scrubLandedCostFromSpec,
  scrubXratedCategoryFromSpec,
  scrubPublicSpec,
} from "./spec-scrubbers.ts";

test("scrubbers · __wholesale key is stripped", () => {
  const spec = { foo: "bar", __wholesale: { offered: true, min_qty: 10 } };
  const out = stripWholesaleFromSpec(spec);
  assert.ok(out && !("__wholesale" in out));
  assert.equal(out?.foo, "bar");
});

test("scrubbers · __competitor_research key is stripped", () => {
  const spec = { foo: "bar", __competitor_research: { channels: [] } };
  const out = scrubCompetitorResearchFromSpec(spec);
  assert.ok(out && !("__competitor_research" in out));
  assert.equal(out?.foo, "bar");
});

test("scrubbers · __landed_cost key is stripped", () => {
  const spec = { foo: "bar", __landed_cost: { dutyVatPence: 1200 } };
  const out = scrubLandedCostFromSpec(spec);
  assert.ok(out && !("__landed_cost" in out));
  assert.equal(out?.foo, "bar");
});

test("scrubbers · __xrated_category key is stripped", () => {
  const spec = { foo: "bar", __xrated_category: "en388-gloves" };
  const out = scrubXratedCategoryFromSpec(spec);
  assert.ok(out && !("__xrated_category" in out));
  assert.equal(out?.foo, "bar");
});

test("scrubPublicSpec · all four admin keys set → clean public object", () => {
  const spec = {
    name: "Camera case",
    __market: { scope: "local" },
    __delivery: { package: { weight_kg: 0.5 } },
    __wholesale: { offered: true, min_qty: 50, price_per_piece_pence: 1200 },
    __competitor_research: { channels: [{ domain: "ex.com" }] },
    __landed_cost: { dutyVatPence: 500 },
    __xrated_category: "en388-gloves",
  };
  const out = scrubPublicSpec(spec) as Record<string, unknown>;
  assert.notEqual(out, null);
  // All four admin keys MUST be absent.
  assert.ok(!("__wholesale" in out));
  assert.ok(!("__competitor_research" in out));
  assert.ok(!("__landed_cost" in out));
  assert.ok(!("__xrated_category" in out));
  // User-visible keys MUST survive.
  assert.equal(out.name, "Camera case");
  assert.deepEqual(out.__market, { scope: "local" });
  assert.deepEqual(out.__delivery, { package: { weight_kg: 0.5 } });
  // Serialised form must not leak admin key names or payload.
  const serialised = JSON.stringify(out);
  assert.ok(!serialised.includes("__wholesale"));
  assert.ok(!serialised.includes("__competitor_research"));
  assert.ok(!serialised.includes("__landed_cost"));
  assert.ok(!serialised.includes("__xrated_category"));
  assert.ok(!serialised.includes("price_per_piece_pence"));
  assert.ok(!serialised.includes("dutyVatPence"));
});

test("scrubPublicSpec · user-visible keys only → passes through unchanged", () => {
  const spec = {
    name: "Rattan basket",
    __market: { scope: "export" },
    __delivery: { export: { countries: [] } },
    __identity: { condition: "handmade" },
    __colors: { entries: [] },
    __returns: { seller_policy: { days_option: 14 } },
  };
  const out = scrubPublicSpec(spec) as Record<string, unknown>;
  assert.deepEqual(out, spec);
});

test("scrubPublicSpec · null / undefined input → null", () => {
  assert.equal(scrubPublicSpec(null), null);
  assert.equal(scrubPublicSpec(undefined), null);
});
