/**
 * POST /api/nex-city/country — persist the visitor's chosen NEX City
 * country to a cookie so the selection survives a page reload.
 *
 * Sealed 2027-01-02 (owner directive: header country flag + dropdown).
 *
 * Body shape: { country: "ID" }  (ISO 3166-1 alpha-2)
 *
 * On success, sets the `nex_city_country` cookie and returns 200.
 * On an unknown code, returns 400 — we never silently accept junk, per
 * the doctrine that the UI must always render a real flag. No PII, no
 * auth — the cookie is a pure UI preference.
 *
 * DELETE /api/nex-city/country — clear the cookie (revert to default).
 */
import { NextResponse } from 'next/server';
import {
  CITY_COUNTRY_COOKIE,
  canonicaliseCountry,
} from '@/lib/nex-city/country';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// One year — long enough to feel sticky, short enough that stale
// accounts eventually drop back to the default.
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'invalid_json' },
      { status: 400 },
    );
  }
  const candidate =
    body && typeof body === 'object' && 'country' in body
      ? (body as { country: unknown }).country
      : null;
  const code =
    typeof candidate === 'string' ? canonicaliseCountry(candidate) : null;
  if (!code) {
    return NextResponse.json(
      { ok: false, error: 'unknown_country' },
      { status: 400 },
    );
  }
  const res = NextResponse.json({ ok: true, country: code }, { status: 200 });
  res.cookies.set({
    name: CITY_COUNTRY_COOKIE,
    value: code,
    path: '/',
    maxAge: COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
}

export async function DELETE(): Promise<NextResponse> {
  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.set({
    name: CITY_COUNTRY_COOKIE,
    value: '',
    path: '/',
    maxAge: 0,
    sameSite: 'lax',
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
}
