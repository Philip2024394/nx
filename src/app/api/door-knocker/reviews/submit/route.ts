/**
 * /api/door-knocker/reviews/submit
 *
 *   POST → 503 review_submission_not_live
 *
 * Scope (owner-authorised 2026-12-19, reviews batch): this build ships
 * the public-facing reviews CAROUSEL and the leave-a-review FORM.
 * Submissions themselves require three pieces that are not yet
 * authorised individually — (a) the Stripe payment lane so an order
 * ref can be minted; (b) the order-ref store so a submission can be
 * gated on "this ref belongs to this reviewer"; (c) the HQ admin
 * moderation surface so a submission can be approved before it goes
 * live. Until those land as separate owner-sealed workstreams, this
 * route always refuses.
 *
 * Design invariants (mirror /api/door-knocker/entitlement):
 *   - POST returns 503 BEFORE any store write. The only work done
 *     before refusal is: same-origin gate, rate limit, and input shape
 *     validation. We validate the shape so a cross-origin or automated
 *     caller sees a predictable 400 when it sends garbage, instead of
 *     a deceptive "your review was saved" on malformed input.
 *   - No `Set-Cookie`, no persistence, no simulated success payloads
 *     anywhere in this file.
 *   - Error codes are structured strings the client can branch on.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { isPlausibleOrderRef } from '@/lib/door-knocker/reviews';

export const dynamic = 'force-dynamic';

const SubmitBody = z.object({
  packageId: z.enum(['starter', 'professional', 'elite']),
  orderRef: z
    .string()
    .trim()
    .refine(isPlausibleOrderRef, { message: 'order_ref_malformed' }),
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().min(20).max(1000),
});

export async function POST(req: Request) {
  // Same-origin gate first — before body parse or any logging.
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { code: 'forbidden_origin', message: origin.reason ?? 'cross-origin blocked' },
      { status: 403 },
    );
  }

  // Resolve visitor only for the rate-limit key. We do NOT branch the
  // 503 on guest vs claimed — the endpoint is uniformly dark.
  const me = await getOrCreateVisitor();
  if (!allow(`door-knocker-review:${me.id}`, 5, 60_000)) {
    return NextResponse.json(
      { code: 'rate_limited', message: 'Too many attempts, slow down.' },
      { status: 429 },
    );
  }

  // Validate shape so a caller sending garbage gets an honest 400
  // rather than the 503 they would get on a well-formed attempt. We
  // do NOT reveal whether the order ref exists — the ref store
  // doesn't exist yet in this build.
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { code: 'bad_json', message: 'Request body must be JSON.' },
      { status: 400 },
    );
  }
  const parsed = SubmitBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: 'invalid_payload',
        message: 'One or more fields were missing or malformed.',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          code: i.code,
        })),
      },
      { status: 400 },
    );
  }

  // Structured refusal. 503 Service Unavailable is the honest HTTP
  // code: the resource exists but the submission lane behind it is
  // not live in this build.
  return NextResponse.json(
    {
      code: 'review_submission_not_live',
      message:
        'Review submissions are not live in this build. Your review was not saved and no order-ref lookup was performed. The order-ref store and HQ moderation queue require separate owner authorisation.',
    },
    { status: 503 },
  );
}
