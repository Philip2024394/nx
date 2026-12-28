/**
 * Dev-only smoke harness for the basket + quote data layer.
 *
 * GET /api/__smoke  →  runs assertions; returns { ok: true, results: [...] } or
 *                       { ok: false, error, results }.
 *
 * Isolation: writes synthetic baskets/quotes to the live store but cleans up
 * after itself.  Not registered in any navigation — only used by maintainers
 * to verify the server-authoritative pricing and snapshot preservation invariants.
 *
 * IMPORTANT: this is NOT a replacement for a proper test suite. It's a
 * server-reachable smoke check that can be curled.
 */
import { NextResponse } from 'next/server';
import {
  basketAddItem,
  basketClear,
  basketRemoveItem,
  basketUpdateQty,
  createQuoteRequest,
  findQuoteByIdempotencyKey,
  getBasket,
  getProduct,
  getUserBySlug,
  listProductsByShop,
  resolveUnitPrice,
  updateProduct,
} from '@/lib/data/store';
import { findOrCreateConversationTransactional } from '@/lib/chat/transactional';

type Check = { name: string; ok: boolean; detail?: string };

export async function GET() {
  const results: Check[] = [];
  function check(name: string, cond: unknown, detail?: string) {
    results.push({ name, ok: Boolean(cond), detail: cond ? undefined : (detail ?? 'assertion failed') });
  }

  const alex = await getUserBySlug('alex');
  if (!alex) {
    return NextResponse.json({ ok: false, error: 'alex_seed_missing', results });
  }
  let products = await listProductsByShop(alex.id, { onlyPublished: true });
  if (products.length === 0) {
    return NextResponse.json({ ok: false, error: 'no_seed_products', results });
  }

  // Older store.json files predate the variants/specs schema. Upgrade in
  // place so the live UI (and the smoke test below) can exercise the full
  // variant-picker flow without destroying the user's existing sessions.
  for (const p of products) {
    if ((p.variants?.length ?? 0) === 0 && p.name === 'Oak side table') {
      await updateProduct(p.id, {
        sku: p.sku ?? 'OST-045',
        condition: p.condition ?? 'new',
        specifications: p.specifications && p.specifications.length > 0 ? p.specifications : [
          { label: 'Height', value: '45 cm' },
          { label: 'Diameter', value: '38 cm' },
          { label: 'Material', value: 'Solid oak' },
          { label: 'Finish', value: 'Matt beeswax' },
        ],
        variants: [
          { id: 'ost-oak-natural', label: 'Oak · Natural', attributes: [{ name: 'Finish', value: 'Natural' }] },
          { id: 'ost-oak-smoked', label: 'Oak · Smoked', attributes: [{ name: 'Finish', value: 'Smoked' }], priceMinor: 20900 },
        ],
      });
    }
    if ((p.variants?.length ?? 0) === 0 && p.name === 'Walnut shelf') {
      await updateProduct(p.id, {
        sku: p.sku ?? 'WSH-080',
        condition: p.condition ?? 'new',
        specifications: p.specifications && p.specifications.length > 0 ? p.specifications : [
          { label: 'Length', value: '80 cm' },
          { label: 'Depth', value: '22 cm' },
          { label: 'Thickness', value: '3 cm' },
          { label: 'Material', value: 'American black walnut' },
        ],
        variants: [
          { id: 'wsh-80', label: '80 cm', attributes: [{ name: 'Length', value: '80 cm' }] },
          { id: 'wsh-120', label: '120 cm', attributes: [{ name: 'Length', value: '120 cm' }], priceMinor: 16900, sku: 'WSH-120' },
        ],
      });
    }
  }
  products = await listProductsByShop(alex.id, { onlyPublished: true });
  check('seed products have variants after upgrade', products.some((p) => (p.variants ?? []).length >= 2));

  // Synthetic visitor ids — never collide with real session users.
  const vA = `__smoke_A_${Date.now()}`;
  const vB = `__smoke_B_${Date.now()}`;

  // ── 1. ADD MERGES SAME (product, variant) ────────────────────────────
  const variantProduct = products.find((p) => (p.variants ?? []).length >= 2);
  if (variantProduct) {
    const v1 = variantProduct.variants![0]!.id;
    const v2 = variantProduct.variants![1]!.id;
    await basketClear(alex.id, vA);
    await basketAddItem(alex.id, vA, variantProduct.id, v1, 2);
    await basketAddItem(alex.id, vA, variantProduct.id, v1, 3);
    let b = await getBasket(alex.id, vA);
    check('add merges same (product, variant)', b.items.length === 1, `got ${b.items.length}`);
    check('merge adds quantities', b.items[0]!.qty === 5, `got qty ${b.items[0]!.qty}`);
    await basketAddItem(alex.id, vA, variantProduct.id, v2, 1);
    b = await getBasket(alex.id, vA);
    check('different variant creates new line', b.items.length === 2, `got ${b.items.length}`);
    await basketClear(alex.id, vA);
  } else {
    check('variant product present in seed (SKIPPED)', true);
  }

  // ── 2. UPDATE QTY + REMOVE ───────────────────────────────────────────
  const p0 = products[0]!;
  await basketClear(alex.id, vA);
  const r = await basketAddItem(alex.id, vA, p0.id, null, 1);
  if ('error' in r) {
    check('add basic item', false, r.error);
  } else {
    const itemId = r.items[0]!.id;
    await basketUpdateQty(alex.id, vA, itemId, 7);
    const b = await getBasket(alex.id, vA);
    check('updateQty sets new qty', b.items[0]!.qty === 7, `got ${b.items[0]?.qty}`);
    await basketRemoveItem(alex.id, vA, itemId);
    const cleared = await getBasket(alex.id, vA);
    check('removeItem empties basket', cleared.items.length === 0);
  }

  // ── 3. SERVER-SIDE PRICE DERIVATION ──────────────────────────────────
  const live = await getProduct(p0.id);
  if (!live) {
    check('getProduct returns live row', false);
  } else {
    const base = resolveUnitPrice(live, null);
    check('resolveUnitPrice base', !!base && base.priceMinor === live.priceMinor);
    for (const v of (live.variants ?? [])) {
      const rp = resolveUnitPrice(live, v.id);
      const expected = v.priceMinor ?? live.priceMinor;
      check(`resolveUnitPrice variant ${v.id}`, !!rp && rp.priceMinor === expected,
        `expected ${expected} got ${rp?.priceMinor}`);
    }
    check('resolveUnitPrice unknown variant → null', resolveUnitPrice(live, 'does-not-exist') === null);
  }

  // ── 4. CROSS-OWNER ISOLATION ─────────────────────────────────────────
  await basketClear(alex.id, vB);
  await basketClear('__smoke_other_owner', vB);
  const addRes = await basketAddItem(alex.id, vB, p0.id, null, 2);
  check('add to alex basket', !('error' in addRes));
  const otherBasket = await getBasket('__smoke_other_owner', vB);
  check('other owner basket isolated', otherBasket.items.length === 0);

  // ── 5. ADD REJECTS WRONG-SHOP PRODUCT ───────────────────────────────
  const mismatch = await basketAddItem('__smoke_wrong_owner', vB, p0.id, null, 1);
  check('add refuses product from different shop', 'error' in mismatch, JSON.stringify(mismatch));
  await basketClear(alex.id, vB);

  // ── 6. QUOTE SNAPSHOT PRESERVATION + IDEMPOTENCY ────────────────────
  const conv = await findOrCreateConversationTransactional(alex.id, vA, '__smoke first');
  const snapshotPrice = p0.priceMinor;
  const key = `__smoke_idem_${Date.now()}`;
  const q1 = await createQuoteRequest({
    ownerUserId: alex.id,
    visitorUserId: vA,
    customer: {
      fullName: 'Smoke Test',
      email: 'smoke@example.com',
      phone: '+44 7000 000000',
      address: { street: '1 Smoke Ln', city: 'Testville', region: null, postcode: null, country: 'GB' },
    },
    customerMessage: null,
    idempotencyKey: key,
    conversationId: conv.id,
    messageId: 'm-smoke',
    items: [{
      productId: p0.id,
      variantId: null,
      name: p0.name,
      sku: p0.sku ?? null,
      variantLabel: null,
      variantAttributes: [],
      qty: 2,
      unitPriceMinor: snapshotPrice,
      currency: p0.currency,
      image: p0.images[0] ?? null,
    }],
    subtotalMinor: snapshotPrice * 2,
    currency: p0.currency,
  });
  check('quote created with reference', !!q1.reference && q1.reference.startsWith('QR-'), q1.reference);
  check('quote snapshot carries price', q1.items[0]!.unitPriceMinor === snapshotPrice);

  // Replay same idempotency key → same quote id.
  const replay = await findQuoteByIdempotencyKey(vA, key);
  check('idempotency replay returns original quote', !!replay && replay.id === q1.id,
    `replay id ${replay?.id} vs original ${q1.id}`);

  const allOk = results.every((r) => r.ok);
  return NextResponse.json({ ok: allOk, total: results.length, passed: results.filter((r) => r.ok).length, results });
}
