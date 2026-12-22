/**
 * NEX HQ error logger — PURE helpers (no server-only side-effects).
 *
 * Extracted so unit tests can import them without pulling in
 * `supabase-admin` / `server-only`. These functions are pure and
 * identical to the ones re-exported from `error-logger.ts` — do not
 * duplicate logic elsewhere.
 */
import { createHash } from 'node:crypto';

export type Severity = 'info' | 'warn' | 'error' | 'fatal' | 'critical' | 'security';

/** Severities that trigger the alert webhook. Owner 2026-12-22. */
export const ALERT_SEVERITIES: ReadonlySet<Severity> = new Set([
  'fatal',
  'critical',
  'security',
]);

/** Allowed error-code namespaces that may bypass severity gating and
 *  always alert. Example: a 'security_*' coded 'error' should still
 *  reach the on-call channel. */
export const ALWAYS_ALERT_CODE_PREFIXES: readonly string[] = [
  'security_',
  'auth_breach_',
  'payment_entitlement_mismatch_',
  'data_loss_',
];

export function shouldAlert(
  severity: Severity,
  errorCode: string | null | undefined,
): boolean {
  if (ALERT_SEVERITIES.has(severity)) return true;
  if (!errorCode) return false;
  return ALWAYS_ALERT_CODE_PREFIXES.some((p) => errorCode.startsWith(p));
}

/** Build the exact payload sent to the webhook. Redacted + capped. */
export interface AlertPayload {
  source: 'nex-hq-error-log';
  correlation_id: string;
  route: string | null;
  error_code: string | null;
  message: string;
  severity: Severity;
  occurred_at: string;
}

export function buildAlertPayload(row: {
  correlation_id: string;
  route?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  severity: Severity;
}): AlertPayload {
  // The message has already been redacted by logError; re-run the
  // string-level redactor to catch anything that slipped past (defence
  // in depth), and cap at 200 chars for alert channels.
  const msg = redactString((row.error_message ?? '').toString()).slice(0, 200);
  return {
    source: 'nex-hq-error-log',
    correlation_id: row.correlation_id,
    route: row.route ?? null,
    error_code: row.error_code ?? null,
    message: msg || 'unknown_error',
    severity: row.severity,
    occurred_at: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------
// Correlation id
// ---------------------------------------------------------------------
export function newCorrelationId(): string {
  // 10 bytes of randomness → up to 16 base36 chars. Not a secret.
  const b = new Uint8Array(10);
  globalThis.crypto.getRandomValues(b);
  const n = BigInt('0x' + Buffer.from(b).toString('hex'));
  return n.toString(36).padStart(16, '0').slice(0, 16);
}

// ---------------------------------------------------------------------
// Redaction
// ---------------------------------------------------------------------
const REDACT_KEY_PATTERNS: RegExp[] = [
  /authorization/i,
  /cookie/i,
  /password/i,
  /pin\b/i,
  /secret/i,
  /token/i,
  /api[-_]?key/i,
  /stripe[-_]?signature/i,
  /x[-_]?signature/i,
  /credit[-_]?card/i,
  /card[-_]?number/i,
  /cvc/i,
  /cvv/i,
  /ssn/i,
  /\bpii\b/i,
];

const REDACT_VALUE_PATTERNS: RegExp[] = [
  /\bsk_(?:live|test)_[A-Za-z0-9]{10,}\b/g,
  /\bpk_(?:live|test)_[A-Za-z0-9]{10,}\b/g,
  /\bwhsec_[A-Za-z0-9]{10,}\b/g,
  /\bsb_(?:secret|service_role|publishable)_[A-Za-z0-9_-]{10,}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{10,}\b/g,
  /([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
];

const MAX_STRING_LENGTH = 512;
const MAX_DEPTH = 6;

export function redactString(s: string): string {
  let out = s;
  for (const pat of REDACT_VALUE_PATTERNS) {
    if (pat.source.includes('@')) {
      out = out.replace(pat, (_m, _local, domain) => `[REDACTED]@${domain}`);
    } else {
      out = out.replace(pat, '[REDACTED]');
    }
  }
  if (out.length > MAX_STRING_LENGTH) {
    out = out.slice(0, MAX_STRING_LENGTH) + '…[truncated]';
  }
  return out;
}

export function redactContext(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > MAX_DEPTH) return '[REDACTED:depth]';
  const t = typeof value;
  if (t === 'string') return redactString(value as string);
  if (t === 'number' || t === 'boolean') return value;
  if (t === 'bigint') return (value as bigint).toString();
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((v) => redactContext(v, depth + 1));
  }
  if (t === 'object') {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(value as Record<string, unknown>).slice(0, 50);
    for (const [k, v] of entries) {
      if (REDACT_KEY_PATTERNS.some((p) => p.test(k))) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactContext(v, depth + 1);
      }
    }
    return out;
  }
  return '[REDACTED:type]';
}

// ---------------------------------------------------------------------
// Fingerprinting
// ---------------------------------------------------------------------
export function stackFingerprint(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const stack = (err as { stack?: string }).stack;
  if (!stack) return null;
  const normalised = stack
    .split('\n')
    .map((line) =>
      line
        .replace(/\(.*?\)/g, '')
        .replace(/:\d+:\d+/g, '')
        .replace(/file:\/\/\/.*?([^/]+)$/g, '$1')
        .trim(),
    )
    .filter((l) => l.length > 0 && !l.startsWith('Error'))
    .slice(0, 8)
    .join('\n');
  return createHash('sha256').update(normalised).digest('hex');
}

export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function dailySalt(): string {
  return new Date().toISOString().slice(0, 10) + ':nex-error-log';
}

export function fingerprintUa(ua?: string): string | null {
  if (!ua) return null;
  return sha256(ua);
}

export function fingerprintIp(ip?: string): string | null {
  if (!ip) return null;
  return sha256(ip + '|' + dailySalt());
}
