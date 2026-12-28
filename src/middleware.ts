import { NextRequest, NextResponse } from 'next/server';
import { getSessionSecret } from '@/lib/session/secret';

/**
 * Guest-first session cookie — minted by middleware so that server components
 * can read it immediately.
 *
 * Why middleware: Next.js 15 forbids setting cookies from server components.
 * Middleware runs in the Edge runtime and CAN set cookies. We only sign and
 * assign an opaque session id here; the actual user row is created lazily by
 * the data store (Node runtime) on first use of the sid.
 *
 * v5.2 §4 — mint-SID rate limit. A hostile client that strips the cookie on
 * every request would otherwise force a fresh guest row + new write-op
 * bucket per hit. Cap new mints at 30 per 10 minutes per upstream IP. Audit
 * emit is deferred to the first Node-side touch (D-V51-3) because this
 * runs in the Edge runtime and cannot import `node:fs`.
 */

const COOKIE = 'nex_sid';
// Stage F P1.1 (2026-12-26): reduced from 365d → 14d. The old year-long
// lifetime meant a stolen cookie was usable for a year even with no
// out-of-band verification. 14d keeps unauthenticated-guest UX smooth
// (same-browser return within a fortnight stays warm) while shrinking
// the exposure window by ~26×. Existing guest sessions keep working —
// their store rows remain; only the Set-Cookie age tightens on the next
// response, which is the standard renew-on-touch pattern.
const COOKIE_MAX_AGE = 60 * 60 * 24 * 14;

/** Edge-safe module-scoped mint-SID limiter. */
const MINT_WINDOW_MS = 10 * 60 * 1000;
// Dev-only override so Playwright e2e suites that mint many ephemeral
// claimed sessions in one run don't hit the production-grade 30-per-10-
// min ceiling. Set NEX_MINT_CAP_DEV=500 in the e2e dev server env.
// In production the override is never honoured.
const MINT_CAP = (() => {
  if (process.env.NODE_ENV !== 'production') {
    const raw = process.env.NEX_MINT_CAP_DEV;
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 30 && n <= 10_000) return n;
    }
  }
  return 30;
})();
const mintBuckets = new Map<string, number[]>();

function mintAllow(ipKey: string): boolean {
  const now = Date.now();
  const cutoff = now - MINT_WINDOW_MS;
  const arr = mintBuckets.get(ipKey) ?? [];
  const live = arr.filter((t) => t >= cutoff);
  if (live.length >= MINT_CAP) {
    mintBuckets.set(ipKey, live);
    return false;
  }
  live.push(now);
  mintBuckets.set(ipKey, live);
  // Cheap bounded LRU: if map grows large, drop oldest.
  if (mintBuckets.size > 1000) {
    const firstKey = mintBuckets.keys().next().value;
    if (firstKey !== undefined) mintBuckets.delete(firstKey);
  }
  return true;
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]!);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomSid(bytes = 24): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return toBase64Url(b);
}

async function sign(sid: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(getSessionSecret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(sid));
  return `${sid}.${toBase64Url(sig)}`;
}

async function verify(signed: string): Promise<string | null> {
  const dot = signed.lastIndexOf('.');
  if (dot < 0) return null;
  const sid = signed.slice(0, dot);
  const mac = signed.slice(dot + 1);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(getSessionSecret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(sid));
  return toBase64Url(sig) === mac ? sid : null;
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const res = NextResponse.next();
  const existing = req.cookies.get(COOKIE)?.value;
  let verified: string | null = null;
  if (existing) verified = await verify(existing);

  if (!verified) {
    // IP-aware mint-SID rate limit. Spec: `cf-connecting-ip` ONLY —
    // never fall back to `x-forwarded-for` (spoofable). When the
    // header is absent (local dev, direct origin hit) all requests
    // bucket together under 'unknown' — conservative, errs toward
    // limiting rather than opening a hole.
    const ipKey = req.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!mintAllow(ipKey)) {
      // Return a 429 without a cookie — the limiter forces a cool-off
      // window rather than silently draining to the floor. The client
      // can retry after the window; legitimate users never see this.
      return new NextResponse(
        JSON.stringify({ error: 'mint_rate_limited' }),
        {
          status: 429,
          headers: { 'content-type': 'application/json' },
        },
      );
    }
    const sid = randomSid();
    const signed = await sign(sid);
    res.cookies.set(COOKIE, signed, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: COOKIE_MAX_AGE,
    });
  }
  return res;
}

export const config = {
  matcher: [
    // Skip static assets + service worker + manifest. Run on everything else.
    '/((?!_next/static|_next/image|icons/|sw.js|manifest.webmanifest|favicon.ico).*)',
  ],
};
