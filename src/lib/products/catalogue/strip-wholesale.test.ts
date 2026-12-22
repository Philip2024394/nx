// src/lib/products/catalogue/strip-wholesale.test.ts
//
// W9 regression · the server-boundary scrub for `__wholesale` must
// never leak trade pricing into the public retail product-detail
// client payload. Ported verbatim from nexapp
// `src/lib/nex-native/catalogue/__tests__/strip-wholesale.test.ts`
// (authored 2026-11-18) with runner adaptation only:
//   · vitest (describe/it/expect) → node:test + node:assert/strict.
//   · import path `../strip-wholesale`
//     → `../../products/spec-scrubbers` (consolidated port).

import { test } from "node:test";
import assert from "node:assert/strict";
import { stripWholesaleFromSpec } from "../spec-scrubbers.ts";
import { WHOLESALE_SPEC_KEY } from "./identity-wholesale-spec.ts";

test("stripWholesaleFromSpec · returns null for null/undefined input", () => {
  assert.equal(stripWholesaleFromSpec(null), null);
  assert.equal(stripWholesaleFromSpec(undefined), null);
});

test("stripWholesaleFromSpec · returns null for primitive input", () => {
  assert.equal(stripWholesaleFromSpec(1), null);
  assert.equal(stripWholesaleFromSpec("string"), null);
  assert.equal(stripWholesaleFromSpec(true), null);
});

test("stripWholesaleFromSpec · returns null for array input (shape mismatch)", () => {
  assert.equal(stripWholesaleFromSpec([]), null);
  assert.equal(stripWholesaleFromSpec([{ __wholesale: {} }]), null);
});

test("stripWholesaleFromSpec · preserves public retail keys intact", () => {
  const spec = {
    __identity: { condition: "new", country_of_manufacture: "ID" },
    __delivery: { package: { weight_kg: 0.5 } },
    __returns: { accepted: true },
    __colors: { primary: "red" },
    condition: "new",
    origin: "Yogyakarta, Indonesia",
  };
  const out = stripWholesaleFromSpec(spec);
  assert.notEqual(out, null);
  assert.deepEqual(out, spec);
});

test("stripWholesaleFromSpec · removes the __wholesale key when present", () => {
  const spec = {
    __identity: { condition: "new" },
    __wholesale: {
      offered: true,
      min_qty: 50,
      price_per_piece_pence: 1200,
      tiers: [{ min_qty: 50, price_per_piece_pence: 1200 }],
    },
  };
  const out = stripWholesaleFromSpec(spec);
  assert.notEqual(out, null);
  assert.deepEqual(out, { __identity: { condition: "new" } });
  assert.ok(out && !(WHOLESALE_SPEC_KEY in out));
  assert.ok(out && !("__wholesale" in out));
});

test("stripWholesaleFromSpec · does not mutate the source object", () => {
  const spec: Record<string, unknown> = {
    __identity: { condition: "new" },
    __wholesale: { offered: true, min_qty: 10, price_per_piece_pence: 500 },
  };
  const snapshot = JSON.stringify(spec);
  const out = stripWholesaleFromSpec(spec);
  assert.equal(JSON.stringify(spec), snapshot);
  assert.ok(out && !("__wholesale" in out));
});

test("stripWholesaleFromSpec · stringifying the output never contains '__wholesale'", () => {
  const spec = {
    name_duplicate: "camera case",
    __wholesale: { offered: true, min_qty: 100, price_per_piece_pence: 850 },
    __identity: { condition: "new" },
  };
  const out = stripWholesaleFromSpec(spec);
  const serialised = JSON.stringify(out);
  assert.ok(!serialised.includes("__wholesale"));
  assert.ok(!serialised.includes("price_per_piece_pence"));
  assert.ok(serialised.includes("__identity"));
});

test("stripWholesaleFromSpec · handles spec without __wholesale (no-op copy)", () => {
  const spec = { foo: "bar", __identity: { condition: "new" } };
  const out = stripWholesaleFromSpec(spec);
  assert.deepEqual(out, spec);
  assert.notEqual(out, spec); // shallow-copied, not aliased
});

test("stripWholesaleFromSpec · preserves nested wholesale-ish strings", () => {
  // If a seller's retail description legitimately contains the string
  // "__wholesale" (e.g. in a how-to-contact-for-trade paragraph), we
  // only remove the reserved top-level key. Nested descriptive text is
  // preserved.
  const spec = {
    description_notes: "Contact us for __wholesale pricing options.",
    __wholesale: { offered: true },
  };
  const out = stripWholesaleFromSpec(spec);
  assert.deepEqual(out, {
    description_notes: "Contact us for __wholesale pricing options.",
  });
  // The DESCRIPTIVE string survives · only the top-level key is removed.
  assert.ok(JSON.stringify(out).includes("Contact us for __wholesale"));
  // But the pricing structural key is gone.
  assert.ok(out && !("__wholesale" in out));
});

test("stripWholesaleFromSpec · empty object spec round-trips to empty object", () => {
  assert.deepEqual(stripWholesaleFromSpec({}), {});
});
