/**
 * POST /api/support — log a support request against the caller's NEX ID.
 *
 * Owner directive 2026-12-22: Free accounts may submit requests for
 * account-access, security and privacy categories. Paid accounts may
 * submit against every category. Paid Business accounts are routed
 * through the same ingestion path but receive priority-handling copy.
 *
 * Identity is NEVER taken from the request body. The authoritative NEX
 * ID is the one resolved from the session cookie by
 * `getOrCreateVisitor()` — the client cannot impersonate another user.
 *
 * Stage S1 (2026-12-26): persistence has two branches, selected by the
 * `NX_SUPABASE_SUPPORT_STORE` feature flag (default OFF):
 *   - Flag OFF — the existing JSON append path at
 *     `data/support-requests.json`. Unchanged behaviour. This is what
 *     runs today and continues to run until the flag is deliberately
 *     turned on in a reviewed environment.
 *   - Flag ON  — the Supabase adapter at
 *     `src/lib/support/store-supabase.ts`, backed by migration 0033.
 *     If the adapter throws, we return HTTP 503 with
 *     `{"error":"persistence_unavailable"}` — the owner-sealed
 *     contract for the Supabase branch. We do NOT silently fall back
 *     to the JSON path. Fail-closed is the owner-sealed contract for
 *     S1. The historical JSON-branch envelope (500 `persist_failed`)
 *     is intentionally left unchanged.
 *
 * This endpoint NEVER promises delivery. It returns a local reference
 * only. A real outbound mail/ticket lane is a separate workstream.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { resolveEntitlement } from '@/lib/billing/entitlement';
import {
  SUPPORT_CATEGORY_IDS,
  isCategoryAllowedForTier,
  supportTierForPlanId,
  makeSupportReference,
  TRANSACTION_REFERENCE_PATTERN,
  type SupportCategoryId,
} from '@/lib/support/categories';
import { isSupabaseSupportStoreEnabledInternal } from '@/lib/support/flag';
import { createSupabaseSupportAdapter } from '@/lib/support/store-supabase';

const Body = z.object({
  // Caller-supplied contact email. Required — we do not fall back to
  // any field on the user record because NexUser has no email field.
  email: z.string().trim().toLowerCase().email().max(254),
  // Category id — validated against the sealed catalogue. Server-side
  // policy decides whether this caller's tier is allowed to submit it.
  categoryId: z.enum(SUPPORT_CATEGORY_IDS as unknown as [SupportCategoryId, ...SupportCategoryId[]]),
  // Optional NX-YYYYMMDD-XXXXXX reference the caller already holds (eg
  // from a receipt). Validated in strict mode so a typo fails fast.
  transactionReference: z.union([
    z.string().regex(TRANSACTION_REFERENCE_PATTERN),
    z.literal(''),
    z.null(),
  ]).optional(),
  description: z.string().trim().min(10).max(4_000),
});

interface SupportRequestRecord {
  reference: string;
  receivedAt: string;
  nexId: string;           // server-resolved; NEVER from body
  slug: string | null;
  tier: 'free' | 'paid' | 'paid_business';
  planId: string;
  email: string;
  categoryId: SupportCategoryId;
  transactionReference: string | null;
  description: string;
}

/**
 * Append a record to data/support-requests.json. We read → push →
 * write under a single awaited sequence; concurrent writers would need
 * an external lock, which is out of scope for a dev-mode log.
 */
async function appendSupportRecord(record: SupportRequestRecord): Promise<void> {
  const dataDir = path.resolve(process.cwd(), 'data');
  const file = path.join(dataDir, 'support-requests.json');
  await fs.mkdir(dataDir, { recursive: true });
  let list: SupportRequestRecord[] = [];
  try {
    const raw = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) list = parsed as SupportRequestRecord[];
  } catch {
    // Missing or unreadable → start fresh. We never surface the parse
    // error to the caller; the write attempt below is authoritative.
  }
  list.push(record);
  await fs.writeFile(file, JSON.stringify(list, null, 2) + '\n', 'utf8');
}

export async function POST(req: Request) {
  // CSRF — reject cross-origin writes before touching session state.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    // Guests cannot submit a request — they'd be unreachable. The UI
    // renders a claim CTA inline so this shouldn't normally fire.
    return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  }
  if (!allow(`support:${me.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body', issues: parsed.error.flatten() }, { status: 400 });
  }
  const { email, categoryId, transactionReference, description } = parsed.data;

  // Resolve entitlement + tier server-side. Client-supplied tier is
  // ignored by design — this is the sealed policy decision point.
  const entitlement = await resolveEntitlement(me);
  const tier = supportTierForPlanId(entitlement.plan.id);
  if (!isCategoryAllowedForTier(categoryId, tier)) {
    return NextResponse.json(
      {
        error: 'category_not_allowed_for_tier',
        tier,
        categoryId,
      },
      { status: 403 },
    );
  }

  const reference = makeSupportReference();
  const normalisedTxn =
    transactionReference && transactionReference !== '' ? transactionReference : null;

  const record: SupportRequestRecord = {
    reference,
    receivedAt: new Date().toISOString(),
    nexId: me.id,
    slug: me.slug ?? null,
    tier,
    planId: entitlement.plan.id,
    email,
    categoryId,
    transactionReference: normalisedTxn,
    description,
  };

  // Stage S1 flag-branch. Supabase path is fail-closed: on any error
  // we return HTTP 503 `persistence_unavailable` — the owner-sealed
  // contract for the Supabase branch. No silent fall-back to the JSON
  // file; that would re-introduce the write-loss failure modes we are
  // migrating away from. Internal adapter error details (table name,
  // Supabase error code) are intentionally NOT surfaced to the client
  // — the bare `catch` discards them.
  if (isSupabaseSupportStoreEnabledInternal()) {
    try {
      await createSupabaseSupportAdapter().append(record);
    } catch {
      return NextResponse.json(
        { error: 'persistence_unavailable' },
        { status: 503 },
      );
    }
  } else {
    try {
      await appendSupportRecord(record);
    } catch {
      // If we can't persist the record we refuse to lie about receipt.
      // Historical JSON-branch envelope — unchanged in S1.
      return NextResponse.json({ error: 'persist_failed' }, { status: 500 });
    }
  }

  return NextResponse.json({
    ok: true,
    reference,
    tier,
    // Human-facing response-target copy is held on the policy module
    // so the UI and the server stay consistent.
  });
}
