/**
 * Isolated HMAC-SHA256 sign + timing-safe verify for cookie-style payloads.
 *
 * Deliberately independent of the live middleware / session modules so
 * it can be unit-tested without a Next request context. The production
 * `src/lib/session/session.ts` and `src/middleware.ts` continue to own
 * the cookie plumbing; this module owns the primitive.
 *
 * Contract:
 *   token  := `${payload}.${base64url(hmac)}`
 *   sign   → deterministic given (secret, payload)
 *   verify → tries current secret, then each previous secret in order
 *            (supports dual-secret rotation window without lockout)
 *   verify uses `crypto.timingSafeEqual` on equal-length buffers.
 *
 * This module runs in Node only — uses `node:crypto`. It does not depend
 * on any browser/edge API.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VerifyOptions {
  /** Current signing secret. Required. */
  current: string;
  /** Older secrets still accepted during a rotation window. Order doesn't matter. */
  previous?: readonly string[];
}

/** Opaque signed token. */
export type SignedToken = string;

const SEPARATOR = '.';

function hmac(secret: string, payload: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Buffer {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

/** Sign `payload` with `secret`. Returns `${payload}.${sig}`. */
export function sign(payload: string, secret: string): SignedToken {
  if (!secret) throw new Error('hmac.sign: empty secret');
  if (payload.includes(SEPARATOR)) {
    // Prevent downstream ambiguity: the token format splits on the
    // final '.', so an embedded '.' in the payload is allowed only if
    // the caller expects it. We allow it — the splitter uses lastIndexOf.
  }
  return `${payload}${SEPARATOR}${b64url(hmac(secret, payload))}`;
}

/**
 * Verify a token. Returns the payload on success, null on failure.
 * Tries the current secret first, then each `previous` secret.
 * Uses `timingSafeEqual` against each candidate signature.
 */
export function verify(token: SignedToken, opts: VerifyOptions): string | null {
  if (!token || typeof token !== 'string') return null;
  const idx = token.lastIndexOf(SEPARATOR);
  if (idx <= 0 || idx >= token.length - 1) return null;
  const payload = token.slice(0, idx);
  const sigPart = token.slice(idx + 1);
  let sig: Buffer;
  try { sig = fromB64url(sigPart); } catch { return null; }

  const candidates = [opts.current, ...(opts.previous ?? [])].filter(Boolean);
  for (const secret of candidates) {
    const expected = hmac(secret, payload);
    if (expected.length !== sig.length) continue;
    if (timingSafeEqual(expected, sig)) return payload;
  }
  return null;
}
