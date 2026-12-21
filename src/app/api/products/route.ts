import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { createProduct, ensureFreeSubscription, listProductsByShop } from '@/lib/data/store';
import { authorizeWrite } from '@/lib/policy/storage-boundary';
import { DISCOUNT_OPTIONS } from '@/lib/promo/pricing';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { resolveEntitlementSnapshot, toShopView, hasWriteAccess } from '@/lib/server/entitlement-resolver';
import { captureRouteError } from '@/lib/server/error-logger';

/**
 * Image data URL validator. Mirrors the avatar contract in /api/profile:
 * only webp/jpeg/png data URLs, size-capped so one listing can never bloat
 * store.json. Caller is expected to resize client-side.
 */
const DATA_IMAGE = z.string().max(600_000).regex(
  /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/,
);

const New = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(4000).default(''),
  priceMinor: z.number().int().min(0).max(10_000_000),
  currency: z.enum(['GBP', 'USD', 'IDR', 'EUR']),
  // Explicit lifecycle. `published` legacy input still accepted and
  // normalised below.
  status: z.enum(['draft', 'published', 'paused']).optional(),
  published: z.boolean().optional(),
  images: z.array(DATA_IMAGE).max(6).default([]),
  // Promotional fields. The client never sends a calculated promo
  // price — only the percentage from the whitelist and an optional
  // expiry. The server derives the promo price on read.
  discountPct: z.number().refine(
    (n) => (DISCOUNT_OPTIONS as readonly number[]).includes(n),
    { message: 'discountPct must be one of the whitelisted percentages' },
  ).optional(),
  discountEndsAt: z.union([z.string().datetime(), z.null()]).optional(),
});

/**
 * POST /api/products — create a product for the caller's shop.
 * Enforces the 5-free published-product cap at creation time when the
 * caller tries to publish straight away.
 */
export async function POST(req: Request) {
  try {
  // CSRF: reject cross-origin product-create.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const visitor = await getOrCreateVisitor();
  if (visitor.state === 'guest') return bad('registration_required', 403);

  // Rate limit: a legitimate seller might bulk-create a handful of
  // listings in quick succession. 30/min covers that; a tight loop
  // creating thousands of product rows hits the ceiling fast.
  if (!allow(`product-create:${visitor.id}`, 30, 60_000)) {
    return bad('rate_limited', 429);
  }

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = New.safeParse(json);
  if (!parsed.success) return bad('invalid_body');

  // Resolve the lifecycle value. `status` wins when supplied; otherwise
  // the legacy `published` boolean maps onto published/draft.
  const status: 'draft' | 'published' | 'paused' =
    parsed.data.status ?? (parsed.data.published ? 'published' : 'draft');
  const published = status === 'published';

  // S3 (launch-readiness blocker, data integrity): a published product
  // with zero images renders as a blank shop-grid tile and is silently
  // dropped by the /offers filter. Reject at the publish boundary.
  // Drafts and paused listings may legitimately exist without images
  // (sellers often add photos last). The per-item image regex + 6-item
  // array cap remain in force via the Zod schema above.
  if (published && parsed.data.images.length === 0) {
    return bad('image_required_for_publish', 422);
  }

  // CC-W3-1: ensure a subscription row exists (create Free when absent;
  // preserve any existing row unchanged). This row is NOT the source of
  // truth for publish allowance — it only tracks the local session state.
  await ensureFreeSubscription(visitor.id);

  // Authoritative Shop allowance comes from the single resolver
  // (reads webhook-written `entitlement_grants`, not any in-memory
  // subscription row). CC-W3-1 is preserved: the resolver cannot be
  // promoted to paid by any client-reachable write path.
  const snap = await resolveEntitlementSnapshot(visitor.id);
  const shopView = toShopView(snap);
  const allowance = shopView.productAllowance;

  if (published) {
    // In grace: existing published listings stay visible but no new
    // publishes are allowed. Pure-free users hit the cap at 5.
    if (shopView.inGrace || !hasWriteAccess(snap, 'shop')) {
      const current = await listProductsByShop(visitor.id, { onlyPublished: true });
      if (current.length >= (shopView.hasPaidShop ? allowance : 5)) {
        return NextResponse.json({
          error: shopView.inGrace ? 'shop_in_grace' : 'allowance_exceeded',
          allowance,
          upgrade: {
            message: shopView.inGrace
              ? 'Your Shop subscription is in the read-only grace period. Reactivate billing to publish new listings.'
              : 'Your free shop includes 5 published products. Upgrade to the Shop Plan to publish more.',
          },
        }, { status: 402 });
      }
    } else {
      // paid + active: cap at the paid allowance
      const current = await listProductsByShop(visitor.id, { onlyPublished: true });
      if (current.length >= allowance) {
        return NextResponse.json({
          error: 'allowance_exceeded',
          allowance,
          upgrade: { message: 'You have reached your Shop publishing allowance.' },
        }, { status: 402 });
      }
    }
  }

  // ─── Storage-boundary gate ────────────────────────────────────────────
  // business_product writes land in the server JSON today. Policy mode
  // is `transitional`; the gate becomes load-bearing when business
  // records migrate to a real managed store and we flip destination to
  // `cloud_business` + mode `strict` — at that point a free_personal
  // write will fail here, not inside the storage client.
  const accountClass = shopView.hasPaidShop && !shopView.inGrace ? 'paid_shop' : 'free_personal';
  const decision = authorizeWrite({
    accountClass,
    resource: 'business_product',
    destination: 'local_server_mock',
    mode: 'transitional',
  });
  if (!decision.allow) {
    return NextResponse.json(
      { error: 'storage_boundary', code: decision.code },
      { status: 403 },
    );
  }

  // ─── Promotional entitlement gate ─────────────────────────────────────
  // A non-zero discount percentage is a PROMOTIONAL PLACEMENT — only
  // available to accounts with active write access to the shop
  // capability (grace is read-only, so promos are not allowed there).
  const wantsPromo = (parsed.data.discountPct ?? 0) > 0;
  if (wantsPromo && !hasWriteAccess(snap, 'shop')) {
    return NextResponse.json({
      error: 'promotion_requires_paid_plan',
      detail: 'Promotional carousel placements require an active NEX Shop Plan. Your ordinary listing is unaffected.',
    }, { status: 402 });
  }
  // A null/absent discountPct means "no promo" — normalize both
  // fields so we never persist orphan expiry without a percentage.
  const discountPct = wantsPromo ? parsed.data.discountPct! : 0;
  const discountEndsAt = wantsPromo ? (parsed.data.discountEndsAt ?? null) : null;

  const p = await createProduct({
    shopUserId: visitor.id,
    name: parsed.data.name,
    description: parsed.data.description,
    priceMinor: parsed.data.priceMinor,
    currency: parsed.data.currency,
    images: parsed.data.images,
    published,
    status,
    discountPct,
    discountEndsAt,
  });
  return NextResponse.json({ product: p });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/products',
      httpMethod: 'POST',
      httpStatus: 500,
      errorCode: 'product_create_internal',
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}

/** GET /api/products?shopUserId=... — list products for a shop. */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const shopUserId = url.searchParams.get('shopUserId');
    if (!shopUserId) return bad('missing_shopUserId');
    const visitor = await getOrCreateVisitor();
    const onlyPublished = shopUserId !== visitor.id;
    const products = await listProductsByShop(shopUserId, { onlyPublished });
    return NextResponse.json({ products });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/products',
      httpMethod: 'GET',
      httpStatus: 500,
      errorCode: 'product_list_internal',
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
