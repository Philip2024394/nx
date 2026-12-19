/**
 * Same-origin enforcement for state-changing API routes (CSRF defense).
 *
 * Why: HttpOnly + SameSite=Lax is good baseline, but Lax relaxes for
 * top-level GET navigations and some browsers still send credentialed
 * requests from attacker-controlled contexts in edge cases. A classic
 * Origin/Referer header check is cheap defence-in-depth and is the
 * industry standard for JSON POST/PATCH/DELETE endpoints.
 *
 * Policy applied here (register A1-adjacent, row A2 + D-03):
 *   - Trust `Origin` when present (modern browsers send it on
 *     state-changing requests: POST/PUT/PATCH/DELETE). Compare the
 *     scheme+host+port of Origin to the request's `Host` header.
 *   - If `Origin` is absent (old curl, server-side forwarders), fall
 *     back to `Referer` and check the same way. A legitimate browser
 *     form submit never lacks both headers.
 *   - If BOTH are absent, reject. Rationale: an attacker-controlled
 *     page submitting via a plain HTML form MIGHT include a `Referer`
 *     but could strip `Origin`; the only non-browser caller legitimately
 *     missing both is a server-side tool that should instead carry an
 *     explicit API token — out of scope today.
 *   - Reject `null` Origin — this is sent by cross-origin iframes with
 *     `sandbox` or by file:// origins. Legitimate top-level NEX usage
 *     never emits `Origin: null`.
 *
 * The check is deliberately a function (not middleware) so individual
 * routes opt in explicitly and any new route author sees the import
 * when they copy a nearby route. Making it a global middleware would
 * silently protect everything which is better in one sense but makes
 * the guarantee invisible at the call site.
 */

/** Result shape — allows callers to distinguish WHY rejection happened. */
export interface SameOriginResult {
  allow: boolean;
  /** For logging / error-response code. Only meaningful when allow=false. */
  reason:
    | 'allowed'
    | 'missing_origin_and_referer'
    | 'origin_null'
    | 'origin_mismatch'
    | 'referer_mismatch'
    | 'malformed_origin'
    | 'malformed_referer'
    | 'missing_host';
}

/**
 * Extract the origin portion ("scheme://host[:port]") of a URL-like
 * header value. Returns null on parse failure.
 */
function parseOrigin(value: string): string | null {
  try {
    const u = new URL(value);
    // URL#origin returns "scheme://host:port" (port omitted if default).
    // That is exactly the comparison grain we want.
    return u.origin;
  } catch {
    return null;
  }
}

/**
 * Build the "expected origin" from the request Host header.
 * In dev the request arrives at http://127.0.0.1:3131 (no X-Forwarded-*);
 * in production we trust the first X-Forwarded-Proto if present, else
 * fall back to a scheme inferred from the connection (we can't inspect
 * the TCP socket from within Next.js — assume https if we are deployed).
 */
function expectedOriginFromHost(req: Request): string | null {
  const host = req.headers.get('host');
  if (!host) return null;
  // X-Forwarded-Proto is trusted here ONLY to decide http vs https; the
  // Host header itself is set by Next.js from the actual request line and
  // cannot be spoofed to a different value than what the client sent.
  const xfp = req.headers.get('x-forwarded-proto');
  const scheme = xfp === 'https' || xfp === 'http'
    ? xfp
    : (process.env.NODE_ENV === 'production' ? 'https' : 'http');
  return `${scheme}://${host}`;
}

/**
 * Enforce that the incoming state-changing request originates from the
 * same origin as the server itself.
 */
export function checkSameOrigin(req: Request): SameOriginResult {
  const expected = expectedOriginFromHost(req);
  if (!expected) return { allow: false, reason: 'missing_host' };

  const origin = req.headers.get('origin');
  if (origin !== null) {
    // Browsers emit the string "null" for sandboxed iframes / data:/file://
    // top-level pages. Reject explicitly.
    if (origin === 'null') return { allow: false, reason: 'origin_null' };
    const parsed = parseOrigin(origin);
    if (!parsed) return { allow: false, reason: 'malformed_origin' };
    if (parsed !== expected) return { allow: false, reason: 'origin_mismatch' };
    return { allow: true, reason: 'allowed' };
  }

  // Origin missing — fall back to Referer.
  const referer = req.headers.get('referer');
  if (referer !== null) {
    const parsed = parseOrigin(referer);
    if (!parsed) return { allow: false, reason: 'malformed_referer' };
    if (parsed !== expected) return { allow: false, reason: 'referer_mismatch' };
    return { allow: true, reason: 'allowed' };
  }

  return { allow: false, reason: 'missing_origin_and_referer' };
}
