/**
 * /api/sample-2/auth/signup
 *
 * Email+password account creation proxy. Browser → this route → Supabase
 * GoTrue /auth/v1/signup.
 *
 * Supabase may return either:
 *   • A full session (email confirmation disabled in project settings)
 *   • A user object with no session (email confirmation required)
 *
 * We surface this difference back to the browser so the UI can tell the
 * user whether to check their inbox or whether they are signed in now.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { signUpWithPassword } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bodySchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(6).max(200),
});

interface GoTrueSessionShape {
  access_token?: string;
  user?: { email?: string | null };
  email?: string | null;
  email_confirmed_at?: string | null;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }
  if (!allow(`sample2:signup:${req.headers.get('x-forwarded-for') ?? 'unknown'}`, 5, 60_000)) {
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

  const result = await signUpWithPassword(parsed.data.email, parsed.data.password);
  if (!result.ok) {
    const code = result.error.code ?? '';
    const human =
      code === 'user_already_exists'
        ? 'An account with this email already exists.'
        : code === 'weak_password'
          ? 'Password is too weak.'
          : result.error.message || 'Sign-up failed.';
    return NextResponse.json(
      { error: 'signup_failed', message: human, code: result.error.code },
      { status: 400 },
    );
  }
  const d = result.data as GoTrueSessionShape;
  const hasSession = typeof d.access_token === 'string' && d.access_token.length > 0;
  const email = d.user?.email ?? d.email ?? parsed.data.email;
  return NextResponse.json({
    ok: true,
    email,
    signedIn: hasSession,
    needsConfirmation: !hasSession,
  });
}
