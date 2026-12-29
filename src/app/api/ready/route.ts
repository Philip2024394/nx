/**
 * GET /api/ready — readiness probe.
 *
 * Purpose: answer "can this process serve real user traffic right now".
 * Returns 200 only if the core, non-optional configuration is present.
 * Reports the status of optional subsystems without blocking on them,
 * so an operator can tell at a glance which capabilities are degraded.
 *
 * Required for 200 (absence → 503 `not_ready`):
 *   - NEX_SESSION_SECRET (session HMAC signing key; without it, auth
 *     cannot verify any cookie)
 *   - NEX_PUBLIC_BASE_URL (used for OAuth redirects, Stripe success/cancel
 *     URLs, and share link construction)
 *
 * Reported but not required (readiness still 200 if these are missing —
 * the affected feature just returns its own 503 at request time):
 *   - Supabase binding (env present + project-ref/URL match)
 *   - Stripe secret present
 *   - R2 credentials present
 *   - OTP email dispatcher configured
 *
 * No PII. No secret values echoed back — only boolean "configured" flags
 * and (where safe) the Supabase project ref. The project ref is a public
 * identifier that appears in every Supabase URL.
 *
 * `runtime: nodejs` because env-var presence checks under Node are the
 * most reliable surface; the Workers runtime inherits the same bindings.
 */
import { NextResponse } from 'next/server';
import { supabaseEnvOrNull } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface SubsystemStatus {
  configured: boolean;
  detail?: string;
}

function checkSupabase(): SubsystemStatus & { projectRef?: string } {
  const env = supabaseEnvOrNull();
  if (!env) return { configured: false, detail: 'env_absent_or_mismatched' };
  return { configured: true, projectRef: env.projectRef };
}

function checkStripe(): SubsystemStatus {
  const key = process.env.NEX_STRIPE_SECRET_KEY ?? '';
  if (!key) return { configured: false, detail: 'secret_key_absent' };
  const whsec = process.env.NEX_STRIPE_WEBHOOK_SECRET ?? '';
  if (!whsec) return { configured: false, detail: 'webhook_secret_absent' };
  const mode = key.startsWith('sk_live_') ? 'live' : 'test';
  const liveAllowed = process.env.NEX_ALLOW_STRIPE_LIVE === '1';
  if (mode === 'live' && !liveAllowed) {
    return { configured: false, detail: 'live_key_present_but_not_allowed' };
  }
  return { configured: true, detail: `mode=${mode}` };
}

function checkR2(): SubsystemStatus {
  const endpoint = process.env.R2_ENDPOINT ?? '';
  const accessKey = process.env.R2_ACCESS_KEY_ID ?? '';
  const secret = process.env.R2_SECRET_ACCESS_KEY ?? '';
  const bucket = process.env.R2_BUCKET ?? '';
  if (!endpoint || !accessKey || !secret || !bucket) {
    return { configured: false, detail: 'credentials_incomplete' };
  }
  return { configured: true };
}

function checkOtpDispatcher(): SubsystemStatus {
  const provider = process.env.NEX_OTP_EMAIL_PROVIDER ?? '';
  const apiKey = process.env.NEX_OTP_EMAIL_API_KEY ?? '';
  const from = process.env.NEX_OTP_EMAIL_FROM ?? '';
  if (!provider) return { configured: false, detail: 'provider_unset' };
  if (!apiKey) return { configured: false, detail: 'api_key_absent' };
  if (!from) return { configured: false, detail: 'from_address_absent' };
  return { configured: true, detail: provider };
}

export async function GET(): Promise<NextResponse> {
  const sessionSecret = (process.env.NEX_SESSION_SECRET ?? '').length > 0;
  const publicBaseUrl = (process.env.NEX_PUBLIC_BASE_URL ?? '').length > 0;

  const required = { sessionSecret, publicBaseUrl };
  const ready = sessionSecret && publicBaseUrl;

  const body = {
    ok: ready,
    service: 'nx',
    timestamp: new Date().toISOString(),
    required,
    optional: {
      supabase: checkSupabase(),
      stripe: checkStripe(),
      r2: checkR2(),
      otpDispatcher: checkOtpDispatcher(),
    },
  };

  return NextResponse.json(body, {
    status: ready ? 200 : 503,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
