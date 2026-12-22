/**
 * NEX HQ error logger — SERVER ONLY.
 *
 * Writes structured error rows into the `error_log` table via the
 * Supabase service_role client. Every public entry point is responsible
 * for:
 *   1. Catching unhandled exceptions.
 *   2. Generating / propagating a correlation id.
 *   3. Redacting PII, secrets, and large payloads before calling
 *      `logError()`.
 *
 * Design rules:
 *   • The logger is FAIL-SAFE. If Supabase is unreachable, the error
 *     response to the user must still succeed. The log insert is
 *     best-effort (promise not awaited at the request level) and any
 *     exception from it is swallowed.
 *   • The logger is RATE-LIMITED. In-process token bucket per
 *     (route + stack fingerprint) to prevent log flooding from retry
 *     storms. Does not persist across restarts — this is a floor, not
 *     a cap. Storm-level protection remains at the DB (90-day
 *     retention) and at the dashboard alert layer.
 *   • The logger NEVER includes: full request body, Authorization
 *     header, Cookie header, Stripe-Signature header, raw IP, raw UA,
 *     or any object whose keys match the redaction blacklist.
 *   • The logger ALWAYS includes: correlation_id, route, http_method,
 *     http_status (when known), severity, error_code, redacted message.
 *
 * Exports:
 *   • `logError(input)`       — fire-and-forget insert; returns the
 *                                correlation_id so callers can stamp
 *                                it into their user-visible error.
 *   • `newCorrelationId()`    — 16-char base36 id. Not a secret.
 *   • `redactContext(obj)`    — exported for tests.
 *   • `stackFingerprint(err)` — exported for tests.
 *
 * Alerts:
 *   An optional webhook (NEX_ERROR_ALERT_WEBHOOK) receives severity
 *   'fatal' events. When the env var is absent, alerts are a no-op.
 */
import 'server-only';
import { adminOrNull } from './supabase-admin';
import {
  newCorrelationId as newCorrelationIdPure,
  redactContext as redactContextPure,
  redactString,
  stackFingerprint as stackFingerprintPure,
  fingerprintUa,
  fingerprintIp,
  shouldAlert,
  buildAlertPayload,
  type Severity,
} from './error-logger-pure';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export type { Severity } from './error-logger-pure';
export { newCorrelationIdPure as newCorrelationId };
export { redactContextPure as redactContext };
export { stackFingerprintPure as stackFingerprint };

export interface LogErrorInput {
  correlationId?: string;
  ownerId?: string | null;
  route?: string;
  httpMethod?: string;
  httpStatus?: number;
  errorCode?: string;
  errorMessage?: string;
  severity?: Severity;
  error?: unknown;
  context?: Record<string, unknown>;
  userAgent?: string;
  ip?: string;
}

// Pure helpers (correlation id, redaction, fingerprinting) are re-exported
// above from `error-logger-pure.ts`. The side-effecting pieces below stay
// here so `server-only` is enforced for the module that touches Supabase.

// ---------------------------------------------------------------------
// Rate limit (in-process token bucket)
// ---------------------------------------------------------------------
interface Bucket {
  tokens: number;
  lastRefill: number;
}

const BUCKET_CAPACITY = 20;      // burst allowance per key
const REFILL_PER_SEC = 1;         // steady-state 1/sec
const BUCKETS = new Map<string, Bucket>();
const BUCKET_LIMIT = 5000;        // cap map size

function takeToken(key: string): boolean {
  const now = Date.now();
  let b = BUCKETS.get(key);
  if (!b) {
    if (BUCKETS.size >= BUCKET_LIMIT) {
      // Evict oldest-touched bucket.
      const first = BUCKETS.keys().next().value;
      if (first) BUCKETS.delete(first);
    }
    b = { tokens: BUCKET_CAPACITY, lastRefill: now };
    BUCKETS.set(key, b);
  }
  const elapsed = (now - b.lastRefill) / 1000;
  b.tokens = Math.min(BUCKET_CAPACITY, b.tokens + elapsed * REFILL_PER_SEC);
  b.lastRefill = now;
  if (b.tokens >= 1) {
    b.tokens -= 1;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------
// Alert webhook (fatal + critical + security, plus always-alert codes)
// ---------------------------------------------------------------------
// Owner 2026-12-22 D3 — reuse NEX_ERROR_ALERT_WEBHOOK, no paid providers.
// The payload is built by `buildAlertPayload` so the identical,
// re-redacted shape is unit-testable and cannot drift from the DB row.
//
// Delivery is best-effort with a short timeout. A failing webhook must
// never impact the request path.
import { dispatchAlert } from './error-logger-alert-dispatch';

async function fireAlert(row: {
  correlation_id: string;
  route?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  severity: Severity;
}): Promise<void> {
  const url = process.env.NEX_ERROR_ALERT_WEBHOOK ?? '';
  if (!url) return;
  await dispatchAlert(url, buildAlertPayload(row), 3000);
}

// ---------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------
export function logError(input: LogErrorInput): string {
  const correlation_id = input.correlationId ?? newCorrelationIdPure();
  const severity: Severity = input.severity ?? 'error';

  // Build the row synchronously so the correlation id is stable for
  // the caller even if the insert is aborted.
  let message = input.errorMessage ?? '';
  if (!message && input.error instanceof Error) {
    message = input.error.message;
  } else if (!message && typeof input.error === 'string') {
    message = input.error;
  }
  message = redactString(message || 'unknown_error');

  const context = (redactContextPure(input.context ?? {}) ?? {}) as Record<
    string,
    unknown
  >;

  const fingerprint = stackFingerprintPure(input.error);

  const row: Record<string, unknown> = {
    correlation_id,
    owner_id: input.ownerId ?? null,
    route: input.route ?? null,
    http_method: input.httpMethod ?? null,
    http_status: input.httpStatus ?? null,
    error_code: input.errorCode ?? null,
    error_message: message,
    severity,
    context,
    stack_fingerprint: fingerprint,
    user_agent_fp: fingerprintUa(input.userAgent),
    ip_fingerprint: fingerprintIp(input.ip),
  };

  const rateKey = `${row.route ?? '-'}|${fingerprint ?? row.error_code ?? '-'}`;
  const allowed = takeToken(rateKey);

  // Fire-and-forget. Never let a logger problem reach the user.
  // The alert must fire INDEPENDENTLY of DB availability — losing the
  // database is exactly when the on-call most needs to know.
  void (async () => {
    if (!allowed) return;

    // Best-effort DB insert. Failure is swallowed.
    const client = adminOrNull();
    if (client) {
      try {
        await client.from('error_log').insert(row);
      } catch {
        // swallow
      }
    }

    // Alert dispatch is independent of DB outcome.
    if (shouldAlert(severity, (row.error_code as string | null) ?? null)) {
      await fireAlert({
        correlation_id: correlation_id,
        route: (row.route as string | null) ?? null,
        error_code: (row.error_code as string | null) ?? null,
        error_message: message,
        severity,
      });
    }
  })();

  return correlation_id;
}

/**
 * Convenience wrapper for route handlers. Call in a `catch` block:
 *
 *     catch (err) {
 *       const cid = captureRouteError(err, { route: '/api/products',
 *                                              httpMethod: 'POST',
 *                                              httpStatus: 500 });
 *       return NextResponse.json(
 *         { error: 'internal', correlation_id: cid },
 *         { status: 500 },
 *       );
 *     }
 */
export function captureRouteError(
  err: unknown,
  meta: Omit<LogErrorInput, 'error' | 'severity'> & { severity?: Severity },
): string {
  return logError({
    ...meta,
    error: err,
    severity: meta.severity ?? 'error',
  });
}
