/**
 * /api/sample-2/auth/reset
 *
 * Password-reset request proxy. Browser → this route → Supabase GoTrue
 * /auth/v1/recover. GoTrue will email the user a magic link that drops
 * them back at the redirect_to URL with a recovery token. Sample-2 does
 * not yet implement the "accept new password" leg — this endpoint only
 * triggers the email.
 *
 * Email delivery depends on the Supabase project's SMTP configuration.
 * If SMTP is not configured in the dashboard, GoTrue returns 200 but no
 * email arrives — that is outside this route's scope.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { requestPasswordRecovery } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bodySchema = z.object({
  email: z.string().trim().email().max(320),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }
  if (!allow(`sample2:reset:${req.headers.get('x-forwarded-for') ?? 'unknown'}`, 5, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const origin_url = req.headers.get('origin') ?? '';
  const redirectTo = origin_url
    ? `${origin_url}/link-page/sample-2/signin?recovered=1`
    : undefined;

  const result = await requestPasswordRecovery(parsed.data.email, redirectTo);
  if (!result.ok) {
    return NextResponse.json(
      { error: 'reset_failed', message: result.error.message, code: result.error.code },
      { status: 400 },
    );
  }
  // Always return a neutral success — GoTrue returns 200 even for unknown
  // emails (to prevent enumeration). We mirror that neutrality.
  return NextResponse.json({ ok: true });
}
