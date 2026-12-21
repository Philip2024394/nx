/**
 * POST /api/hq/error-report
 *
 * Client-side error boundary telemetry sink. Called by:
 *   • src/app/error.tsx          (route-segment errors)
 *   • src/app/global-error.tsx   (root errors)
 *
 * Accepts a minimal payload:
 *   { correlationId: string, message?: string, digest?: string,
 *     fatal?: boolean, location?: string }
 *
 * The body is passed through the same redactor as server-side logs
 * before persistence, so a malicious / buggy client cannot smuggle
 * secrets into the HQ log via this endpoint.
 *
 * Responses are always 204 — the endpoint is fire-and-forget telemetry
 * and must never leak detail about whether the row landed in the log.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { logError, redactContext } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface Body {
  correlationId?: string;
  message?: string;
  digest?: string;
  fatal?: boolean;
  location?: string;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: Body = {};
  try {
    const raw = (await req.json()) as unknown;
    if (raw && typeof raw === 'object') body = raw as Body;
  } catch {
    body = {};
  }

  const me = await getVisitorOrNull();

  // Redact and clamp every field before logging. Clients can be hostile.
  const message = typeof body.message === 'string'
    ? body.message.slice(0, 200)
    : 'client_error';
  const context = redactContext({
    source: 'client_error_boundary',
    digest: body.digest ?? null,
    location: body.location ?? null,
  }) as Record<string, unknown>;

  logError({
    correlationId:
      typeof body.correlationId === 'string' && body.correlationId.length < 64
        ? body.correlationId
        : undefined,
    ownerId: me?.id ?? null,
    route: typeof body.location === 'string' ? body.location.slice(0, 120) : undefined,
    httpMethod: 'CLIENT',
    errorCode: 'client_boundary',
    errorMessage: message,
    severity: body.fatal ? 'fatal' : 'error',
    context,
    userAgent: req.headers.get('user-agent') ?? undefined,
    ip:
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      req.headers.get('cf-connecting-ip') ??
      undefined,
  });

  return new NextResponse(null, { status: 204 });
}
