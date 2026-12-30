/**
 * /api/sample-2/auth/signin
 *
 * Email+password sign-in proxy. Browser → this route → Supabase GoTrue.
 * Keeps the Supabase anon key and URL server-side (NEX_SUPABASE_* env
 * vars are not NEXT_PUBLIC_).
 *
 * Returns `{ ok, email }` on success so the sample-2 page can flip into
 * its signed-in state. The GoTrue access token is NOT returned to the
 * browser — sample-2 uses a localStorage mock of signed-in state; the
 * real session trust boundary will live on the real Link Page.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { signInWithPassword } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bodySchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(6).max(200),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }
  if (!allow(`sample2:signin:${req.headers.get('x-forwarded-for') ?? 'unknown'}`, 10, 60_000)) {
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

  const result = await signInWithPassword(parsed.data.email, parsed.data.password);
  if (!result.ok) {
    const code = result.error.code ?? '';
    const human =
      code === 'invalid_credentials'
        ? 'Incorrect email or password.'
        : result.error.message || 'Sign-in failed.';
    return NextResponse.json(
      { error: 'signin_failed', message: human, code: result.error.code },
      { status: 400 },
    );
  }
  return NextResponse.json({
    ok: true,
    email: result.data.user.email,
  });
}
