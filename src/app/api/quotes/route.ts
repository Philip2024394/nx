/**
 * Quote Request submission.
 *
 * POST /api/quotes
 *   Body: {
 *     ownerUserId,
 *     customer: { fullName, email, phone, address: {street, city, region?, postcode?, country} },
 *     customerMessage?,
 *     idempotencyKey   // client supplies; dedupes double-submits & retries
 *   }
 *
 * Server-authoritative flow:
 *   1. Resolve visitor from session cookie. Guests work; cannot submit to self.
 *   2. Rate-limit per visitor.
 *   3. If a quote with this (visitor, idempotencyKey) already exists → return it (dedupe).
 *   4. Load the live basket.  Snapshot prices from server-side products.
 *      Client-supplied prices are NEVER accepted — the server builds the snapshot.
 *   5. Validate all lines available + single currency.
 *   6. Create / reuse a conversation; append a structured [QUOTE_REQUEST] message.
 *   7. Persist the QuoteRequest with the chat message id.
 *   8. Clear the basket on success.
 *   9. If the customer is a claimed user, save details for future prefill.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  basketClear,
  createQuoteRequest,
  findQuoteByIdempotencyKey,
  getBasket,
  getProduct,
  getUser,
  resolveUnitPrice,
  updateUser,
} from '@/lib/data/store';
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
} from '@/lib/chat/transactional';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import type { Currency, QuoteItemSnapshot, QuoteRequest } from '@/lib/types';

const AddressSchema = z.object({
  street: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(120),
  region: z.string().trim().max(120).optional().nullable(),
  postcode: z.string().trim().max(32).optional().nullable(),
  country: z.string().trim().min(1).max(120),
});

const CustomerSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  // Basic email format check — intentionally loose but rejects clearly bad input.
  email: z.string().trim().min(3).max(320).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'invalid_email'),
  // International phone. Accepts digits, spaces, dashes, parentheses, leading +.
  // Does NOT assume UK/Indonesia format. Minimum 6 digits in total.
  phone: z.string().trim().min(6).max(32).refine(
    (v) => /^\+?[0-9 ()\-.]{6,}$/.test(v) && v.replace(/\D/g, '').length >= 6,
    'invalid_phone'
  ),
  address: AddressSchema,
});

const Body = z.object({
  ownerUserId: z.string().min(1),
  customer: CustomerSchema,
  customerMessage: z.string().trim().max(2000).optional().nullable(),
  idempotencyKey: z.string().min(8).max(128),
});

function fmtPrice(minor: number, currency: string): string {
  const major = (minor / 100).toFixed(2);
  const symbol = currency === 'GBP' ? '£' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '';
  return `${symbol}${major} ${currency}`;
}

function renderStructuredMessage(q: QuoteRequest): string {
  // Structured prefix so the message renderer can detect & show a card.
  // Followed by a human-readable text block (for anyone viewing raw).
  const payload = {
    kind: 'quote_request',
    quoteId: q.id,
    reference: q.reference,
  };
  const header = `[QUOTE_REQUEST]${JSON.stringify(payload)}`;
  const lines = [
    `QUOTE REQUEST — ${q.reference}`,
    '',
    'Customer:',
    `· ${q.customer.fullName}`,
    `· ${q.customer.email}`,
    `· ${q.customer.phone}`,
    `· ${q.customer.address.street}, ${q.customer.address.city}${q.customer.address.region ? ', ' + q.customer.address.region : ''}${q.customer.address.postcode ? ' ' + q.customer.address.postcode : ''}, ${q.customer.address.country}`,
    '',
    'Products requested:',
    ...q.items.map((it, i) => {
      const parts: string[] = [`${i + 1}. ${it.name}`];
      if (it.sku) parts.push(`   Ref: ${it.sku}`);
      if (it.variantLabel) parts.push(`   Variant: ${it.variantLabel}`);
      parts.push(`   Qty: ${it.qty}`);
      parts.push(`   Unit: ${fmtPrice(it.unitPriceMinor, it.currency)}`);
      parts.push(`   Subtotal: ${fmtPrice(it.unitPriceMinor * it.qty, it.currency)}`);
      return parts.join('\n');
    }),
    '',
    `Displayed subtotal: ${fmtPrice(q.subtotalMinor, q.currency)}`,
    `Delivery: To be confirmed by the business.`,
    ...(q.customerMessage ? ['', 'Customer message:', q.customerMessage] : []),
  ];
  return `${header}\n${lines.join('\n')}`;
}

export async function POST(req: Request) {
  // CSRF: reject cross-origin quote submission.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return bad('invalid_content_type');
  }
  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    // Expose field-level issues so the UI can render inline validation.
    return NextResponse.json({ error: 'invalid_body', issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })) }, { status: 400 });
  }
  const { ownerUserId, customer, customerMessage, idempotencyKey } = parsed.data;

  const visitor = await getOrCreateVisitor();
  const owner = await getUser(ownerUserId);
  if (!owner) return bad('owner_not_found', 404);
  if (owner.id === visitor.id) return bad('cannot_quote_self');

  if (!allow(`quote:${visitor.id}`, 10, 60_000)) return bad('rate_limited', 429);

  // Idempotency: if a quote with this key already exists for this visitor,
  // return it rather than double-submitting.
  const existing = await findQuoteByIdempotencyKey(visitor.id, idempotencyKey);
  if (existing) {
    return NextResponse.json({ quote: existing, deduped: true });
  }

  // Load basket + build SERVER-AUTHORITATIVE snapshot.
  const basket = await getBasket(ownerUserId, visitor.id);
  if (basket.items.length === 0) return bad('basket_empty');

  const snapshots: QuoteItemSnapshot[] = [];
  const currencyBag = new Set<Currency>();
  for (const row of basket.items) {
    const p = await getProduct(row.productId);
    if (!p || p.shopUserId !== ownerUserId || !p.published) {
      return bad('line_unavailable', 409);
    }
    const priced = resolveUnitPrice(p, row.variantId);
    if (!priced) return bad('variant_missing', 409);
    const variant = row.variantId ? (p.variants ?? []).find((x) => x.id === row.variantId) ?? null : null;
    currencyBag.add(priced.currency);
    snapshots.push({
      productId: p.id,
      variantId: row.variantId,
      name: p.name,
      sku: variant?.sku ?? p.sku ?? null,
      variantLabel: variant?.label ?? null,
      variantAttributes: variant?.attributes ?? [],
      qty: row.qty,
      unitPriceMinor: priced.priceMinor,
      currency: priced.currency,
      image: variant?.image ?? p.images[0] ?? null,
    });
  }
  if (currencyBag.size !== 1) return bad('mixed_currency', 409);
  const currency = [...currencyBag][0]!;
  const subtotalMinor = snapshots.reduce((acc, s) => acc + s.unitPriceMinor * s.qty, 0);

  // Deliver into the chat conversation.
  const conversation = await findOrCreateConversationTransactional(
    owner.id,
    visitor.id,
    `Quote request submitted (${snapshots.length} item${snapshots.length === 1 ? '' : 's'})`
  );
  if (conversation.status === 'blocked' || conversation.status === 'declined') {
    return bad('conversation_closed', 403);
  }

  // Create the quote first (without messageId) so we can embed its real id in the chat body.
  // Order: create quote → render structured message → post message → attach messageId.
  const draftQuote = await createQuoteRequest({
    ownerUserId: owner.id,
    visitorUserId: visitor.id,
    customer: {
      fullName: customer.fullName,
      email: customer.email,
      phone: customer.phone,
      address: {
        street: customer.address.street,
        city: customer.address.city,
        region: customer.address.region ?? null,
        postcode: customer.address.postcode ?? null,
        country: customer.address.country,
      },
    },
    customerMessage: customerMessage ?? null,
    idempotencyKey,
    conversationId: conversation.id,
    messageId: '', // filled below
    items: snapshots,
    subtotalMinor,
    currency,
  });
  const body = renderStructuredMessage(draftQuote);
  const message = await insertMessageTransactional(conversation.id, visitor.id, body);
  // Backfill messageId on the quote record for cross-reference.
  draftQuote.messageId = message.id;

  // Clear the basket on success — a new request will have a new reference.
  await basketClear(owner.id, visitor.id);

  // Prefill save: only for claimed users, never for guests.
  if (visitor.state === 'claimed') {
    await updateUser(visitor.id, {
      savedQuoteDetails: {
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        address: {
          street: customer.address.street,
          city: customer.address.city,
          region: customer.address.region ?? null,
          postcode: customer.address.postcode ?? null,
          country: customer.address.country,
        },
      },
    });
  }

  return NextResponse.json({ quote: draftQuote, conversation, message });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
