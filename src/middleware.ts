import { NextRequest, NextResponse } from 'next/server';

/**
 * Guest-first session cookie — minted by middleware so that server components
 * can read it immediately.
 *
 * Why middleware: Next.js 15 forbids setting cookies from server components.
 * Middleware runs in the Edge runtime and CAN set cookies. We only sign and
 * assign an opaque session id here; the actual user row is created lazily by
 * the data store (Node runtime) on first use of the sid.
 */

const COOKIE = 'nex_sid';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function secret(): string {
  return process.env.NEX_SESSION_SECRET || 'dev-insecure-secret-change-me';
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
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(sid));
  return `${sid}.${toBase64Url(sig)}`;
}

async function verify(signed: string): Promise<string | null> {
  const dot = signed.lastIndexOf('.');
  if (dot < 0) return null;
  const sid = signed.slice(0, dot);
  const mac = signed.slice(dot + 1);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(sid));
  return toBase64Url(sig) === mac ? sid : null;
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const res = NextResponse.next();
  const existing = req.cookies.get(COOKIE)?.value;
  let verified: string | null = null;
  if (existing) verified = await verify(existing);

  if (!verified) {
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
